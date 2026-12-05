import { createHash } from "node:crypto";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { InvalidAudioInput } from "../../../application/InvalidAudioInput.js";
import { VoiceMailModelError } from "../../../application/VoiceMailModelError.js";
import {
  VoiceMailThreadConflict, VoiceMailThreadNotAwaitingInput, VoiceMailThreadNotFound, type VoiceMailRequests,
} from "../../../application/VoiceMailRequests.js";
import type { VoiceMailRunSnapshot } from "../../../domain/VoiceMailRun.js";
import { AudioTooLarge, maxAudioBytes, readFixture, useTemporaryAudio, validateWave } from "./audioInput.js";

const maxMemoLength = 2000;
type RequestInput = { threadId: string } & ({ kind: "audio"; bytes: Buffer } | { kind: "text"; text: string });

interface HttpOptions {
  fixtureDirectory: string;
  audioMode: "demo" | "gemini";
  webOrigins?: readonly string[];
  logger?: boolean;
}

export function createVoiceMailHttp(requests: VoiceMailRequests, options: HttpOptions) {
  const app = Fastify({
    logger: options.logger ?? false,
    // Let the shared 128-character validator reject the first out-of-range ID.
    routerOptions: { maxParamLength: 129 },
  });
  void app.register(cors, { origin: [...(options.webOrigins ?? [])], methods: ["GET", "POST"] });
  void app.register(multipart, { limits: { files: 1, fields: 2, parts: 4, fileSize: maxAudioBytes, fieldSize: 16_384 } });

  app.setErrorHandler((error, request, reply) => {
    const status = error && typeof error === "object" && "statusCode" in error ? error.statusCode : undefined;
    if (error instanceof VoiceMailThreadConflict) {
      return sendError(reply, 409, "thread_conflict", error.message);
    }
    if (error instanceof VoiceMailThreadNotFound) {
      return sendError(reply, 404, "thread_not_found", error.message);
    }
    if (error instanceof VoiceMailThreadNotAwaitingInput) {
      return sendError(reply, 409, "thread_not_awaiting_input", error.message);
    }
    if (error instanceof VoiceMailModelError) {
      request.log.warn({ err: error }, "Voice-mail model request failed");
      if (error.reason === "rate_limited") {
        return sendError(reply, 429, "model_rate_limited", "The model request limit was reached. Try again later.");
      }
      return sendError(reply, 503, "model_unavailable", "The model is temporarily unavailable. Try again later.");
    }
    if (error instanceof AudioTooLarge) {
      return sendError(reply, 413, "audio_too_large", "The audio limit is 10 MiB.");
    }
    if (status === 413) return sendError(reply, 413, "payload_too_large", "The request body is too large.");
    if (error instanceof InvalidAudioInput) {
      return sendError(reply, 400, "invalid_input", error.message);
    }
    if (status === 400 || status === 415) {
      return sendError(reply, status, "invalid_input", "Send a WAV or a typed memo.");
    }
    request.log.error({ err: error }, "Voice-mail processing failed");
    return sendError(reply, 500, "processing_failed", "The server could not complete the request.");
  });

  app.get("/v1/voice-mail/config", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    return { audioMode: options.audioMode };
  });

  app.post("/v1/voice-mail/process", async (request) => {
    const input = request.isMultipart()
      ? await readUpload(request)
      : await readJson(request.body, options.fixtureDirectory);
    if (input.kind === "text") {
      const fingerprint = `text:${createHash("sha256").update(input.text).digest("hex")}`;
      return resultBody(await requests.process(input.threadId, { kind: "text", text: input.text }, fingerprint));
    }
    validateWave(input.bytes);
    const fingerprint = createHash("sha256").update(input.bytes).digest("hex");
    const result = await useTemporaryAudio(input.bytes, (audio) => requests.process(input.threadId, audio, fingerprint));
    return resultBody(result);
  });

  app.post<{ Params: { thread_id: string } }>("/v1/voice-mail/:thread_id/clarify", async (request) => {
    const threadId = parseThreadId(request.params.thread_id);
    const body = readObject(request.body);
    const text = parseMemo(body.text);
    if ("questionId" in body && (typeof body.questionId !== "string" || !/^question-[1-2]$/.test(body.questionId))) {
      throw new InvalidAudioInput("questionId must identify a clarification question.");
    }
    const reply = typeof body.questionId === "string" ? { text, questionId: body.questionId } : { text };
    return resultBody(await requests.clarify(threadId, reply));
  });

  app.get<{ Params: { thread_id: string } }>("/v1/voice-mail/:thread_id/history", async (request, reply) => {
    const threadId = parseThreadId(request.params.thread_id);
    const history = await requests.getHistory(threadId);
    if (history === null) return sendError(reply, 404, "thread_not_found", "No result exists for this thread.");
    return {
      threadId,
      result: resultBody(history.result),
      steps: history.steps.map((name) => ({ name })),
    };
  });

  return app;
}

async function readUpload(request: FastifyRequest): Promise<RequestInput> {
  let rawThreadId: unknown;
  let text: string | undefined;
  let bytes: Buffer | undefined;
  try {
    for await (const part of request.parts()) {
      if (part.type === "file" && part.fieldname === "audio" && bytes === undefined) {
        bytes = await part.toBuffer();
      } else if (part.type === "field" && part.fieldname === "thread_id" &&
        rawThreadId === undefined && !part.valueTruncated) {
        rawThreadId = part.value;
      } else if (part.type === "field" && part.fieldname === "text" && text === undefined && !part.valueTruncated) {
        text = parseMemo(part.value);
      } else {
        throw new InvalidAudioInput("Multipart requires thread_id and exactly one audio or text field.");
      }
    }
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "FST_REQ_FILE_TOO_LARGE") {
      throw new AudioTooLarge();
    }
    if (error instanceof InvalidAudioInput) throw error;
    throw new InvalidAudioInput("Malformed multipart input.");
  }
  if ((bytes === undefined) === (text === undefined)) {
    throw new InvalidAudioInput("Provide exactly one audio file or text memo.");
  }
  const threadId = parseThreadId(rawThreadId);
  return text === undefined ? { kind: "audio", threadId, bytes: bytes! } : { kind: "text", threadId, text };
}

async function readJson(value: unknown, fixtureDirectory: string): Promise<RequestInput> {
  const body = readObject(value);
  const threadId = parseThreadId(body.thread_id);
  if (("file_path" in body) === ("text" in body) || "audio" in body) {
    throw new InvalidAudioInput("JSON requests require thread_id and exactly one file_path or text field.");
  }
  if ("text" in body) return { kind: "text", threadId, text: parseMemo(body.text) };
  return { kind: "audio", threadId, bytes: await readFixture(fixtureDirectory, body.file_path) };
}

function readObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new InvalidAudioInput("Request body must be a JSON object.");
  }
  return value as Record<string, unknown>;
}

function parseMemo(value: unknown): string {
  if (typeof value !== "string") throw new InvalidAudioInput("A text memo is required.");
  const text = value.trim();
  if (!text || text.length > maxMemoLength) {
    throw new InvalidAudioInput(`Text must be 1–${maxMemoLength} characters.`);
  }
  return text;
}

function parseThreadId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value)) {
    throw new InvalidAudioInput("thread_id must be 1–128 letters, digits, periods, underscores, or hyphens.");
  }
  return value;
}

function resultBody(run: VoiceMailRunSnapshot) {
  const { threadId, status, stopReason, recipientName, recipientEmail, subject, body, dueDate, score, feedback,
    revisionCount, contactChange } = run;
  if (status !== "sent" && status !== "needs_review" && status !== "needs_input") {
    throw new Error("The workflow result is not ready.");
  }
  return {
    threadId,
    status: status === "sent" ? "simulated_sent" : status,
    stopReason,
    recipientName,
    recipientEmail,
    subject,
    body,
    dueDate,
    score,
    feedback,
    revisionCount,
    contactChange,
    ...(run.inputKind ? { inputKind: run.inputKind, transcript: run.transcript, reprompt: run.reprompt ?? null } : {}),
  };
}

function sendError(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message } });
}
