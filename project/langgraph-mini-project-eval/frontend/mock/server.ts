// Local mock of the backend HTTP contract in ../handoff.md (fictional data).
// Run: npm run mock   (PORT=8787, MOCK_DELAY_MS=600 by default)
//
// Input: multipart `audio` (WAV) or `text`, or JSON {thread_id, file_path} or {thread_id, text}.
// Contract: /Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/input-reprompt/contract.md
//
// Scenario selection — deterministic, for UI and contract checks:
//   file name contains "noisy", or text contains "잡음"/"noise" → needs_input / unclear_input (reprompt)
//   file name contains "missing", or text without "서지아"     → needs_input / recipient_missing (reprompt)
//   POST /v1/voice-mail/{id}/clarify {text, questionId?}: an answer naming "서지아" completes the run; otherwise
//     it asks again (attempt 2) and after 2 answers ends as needs_review / clarification_exhausted
//   thread_id starts with "review" → simulated_sent with score 3 after 2 revisions (policy A, Step 3)
//   thread_id starts with "retry"  → simulated_sent after 1 revision
//   thread_id starts with "boom"   → HTTP 500
//   thread_id starts with "ratelimit"   → HTTP 429 model_rate_limited
//   thread_id starts with "unavailable" → HTTP 503 model_unavailable
//   otherwise                      → simulated_sent to 서지아, score 4
// GET /v1/voice-mail/config → { audioMode: "demo" } (the mock is always example analysis).
// Errors use the backend envelope { error: { code, message } }; a malformed thread_id is
// 400 invalid_input on process and history, a well-formed absent one 404 thread_not_found.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isAbsolute, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import type { HistoryStep, InputKind, VoiceMailHistory, VoiceMailResult } from "../src/domain/VoiceMail.js";

const FIXTURE_DIR = join(import.meta.dirname, "..", "..", "evaluation", "fixtures");
const THREAD_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/; // same as backend parseThreadId
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // mirrors the backend limit observed on 2026-12-04
const MAX_TEXT = 2000;
const MAX_CLARIFICATIONS = 2;
const KNOWN_NAME = "서지아";

interface Stored {
  fingerprint: string;
  history: VoiceMailHistory;
  replies: { text: string; questionId: string }[];
}

export interface MockOptions {
  delayMs?: number;
  log?: (line: string) => void;
}

export function createMockServer(options: MockOptions = {}): Server {
  const runs = new Map<string, Stored>();
  const inFlight = new Set<string>();
  const log = options.log ?? (() => {});

  return createServer(async (req, res) => {
    // Permissive CORS so a browser page or test DOM on another origin can call the mock.
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    res.setHeader("access-control-allow-headers", "content-type");
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
    try {
      const url = new URL(req.url ?? "/", "http://mock");
      const historyMatch = /^\/v1\/voice-mail\/([^/]+)\/history$/.exec(url.pathname);
      const clarifyMatch = /^\/v1\/voice-mail\/([^/]+)\/clarify$/.exec(url.pathname);
      if (req.method === "GET" && url.pathname === "/v1/voice-mail/config") {
        json(res, 200, { audioMode: "demo" });
      } else if (req.method === "POST" && url.pathname === "/v1/voice-mail/process") {
        await handleProcess(req, res);
      } else if (req.method === "POST" && clarifyMatch) {
        await handleClarify(req, res, decodeURIComponent(clarifyMatch[1]!));
      } else if (req.method === "GET" && historyMatch) {
        const threadId = decodeURIComponent(historyMatch[1]!);
        if (!THREAD_ID.test(threadId)) return error(res, 400, "invalid_input", "thread_id is invalid.");
        const stored = runs.get(threadId);
        if (!stored) return error(res, 404, "thread_not_found", `No run for thread_id "${threadId}".`);
        json(res, 200, stored.history);
      } else {
        error(res, 404, "route_not_found", `${req.method} ${url.pathname} is not part of the contract.`);
      }
    } catch (e) {
      error(res, 500, "mock_failure", String(e));
    }
  });

  async function handleProcess(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const input = await readInput(req);
    if ("error" in input) return error(res, 400, input.code, input.error);
    const { threadId } = input;
    if (!THREAD_ID.test(threadId)) return error(res, 400, "invalid_input", "thread_id is invalid.");
    const hash = createHash("sha256");
    if (input.kind === "audio") {
      if (input.audio.length > MAX_AUDIO_BYTES) return error(res, 413, "audio_too_large", "The audio limit is 10 MiB.");
      if (!isValidWav(input.audio)) return error(res, 400, "invalid_audio", "audio must contain valid WAV format and audio data.");
      hash.update("audio\0").update(input.audio);
    } else {
      hash.update("text\0").update(input.text);
    }
    const fingerprint = hash.digest("hex");
    const existing = runs.get(threadId);
    if (existing) {
      if (existing.fingerprint === fingerprint) return json(res, 200, existing.history.result);
      return error(res, 409, "thread_conflict", "thread_id already has a different input.");
    }
    if (inFlight.has(threadId)) return error(res, 409, "thread_in_progress", "thread_id is already running.");
    if (threadId.startsWith("boom")) return error(res, 500, "workflow_failed", "Simulated provider failure.");
    if (threadId.startsWith("ratelimit")) {
      return error(res, 429, "model_rate_limited", "The model request limit was reached. Try again later.");
    }
    if (threadId.startsWith("unavailable")) {
      return error(res, 503, "model_unavailable", "The model is temporarily unavailable. Try again later.");
    }

    inFlight.add(threadId);
    try {
      if (options.delayMs) await new Promise((r) => setTimeout(r, options.delayMs));
      const history = scenario(threadId, input);
      runs.set(threadId, { fingerprint, history, replies: [] });
      if (history.result.status === "simulated_sent") {
        log(`[mock simulated send] thread=${threadId} to=${history.result.recipientEmail}`);
      }
      json(res, 200, history.result);
    } finally {
      inFlight.delete(threadId);
    }
  }

  async function handleClarify(req: IncomingMessage, res: ServerResponse, threadId: string): Promise<void> {
    if (!THREAD_ID.test(threadId)) return error(res, 400, "invalid_input", "thread_id is invalid.");
    const raw = await readBody(req);
    let body: unknown;
    try {
      body = JSON.parse(raw.toString("utf8"));
    } catch {
      return error(res, 400, "invalid_input", "Send JSON {\"text\": \"...\"}.");
    }
    const reply = body && typeof body === "object" ? body as { text?: unknown; questionId?: unknown } : null;
    const text = normalizeText(reply?.text);
    if (text === null) return error(res, 400, "invalid_input", `text must be 1–${MAX_TEXT} characters.`);
    const questionId = reply?.questionId;
    if (questionId !== undefined && (typeof questionId !== "string" || !/^question-[1-2]$/.test(questionId))) {
      return error(res, 400, "invalid_input", "questionId must identify a clarification question.");
    }
    const stored = runs.get(threadId);
    if (!stored) return error(res, 404, "thread_not_found", `No run for thread_id "${threadId}".`);
    if (stored.replies.some((saved) => saved.text === text && (questionId === undefined || saved.questionId === questionId))) {
      return json(res, 200, stored.history.result);
    }
    const pendingId = stored.history.result.reprompt?.questionId;
    if (stored.history.result.status !== "needs_input" || !pendingId || (questionId !== undefined && questionId !== pendingId)) {
      return error(res, 409, "thread_not_awaiting_input", "This thread is not waiting for more input.");
    }
    if (inFlight.has(threadId)) return error(res, 409, "thread_in_progress", "thread_id is already running.");
    inFlight.add(threadId);
    try {
      if (options.delayMs) await new Promise((r) => setTimeout(r, options.delayMs));
      stored.replies.push({ text, questionId: pendingId });
      stored.history = applyClarification(stored.history, text, stored.replies.length);
      if (stored.history.result.status === "simulated_sent") {
        log(`[mock simulated send] thread=${threadId} to=${stored.history.result.recipientEmail}`);
      }
      json(res, 200, stored.history.result);
    } finally {
      inFlight.delete(threadId);
    }
  }
}

function normalizeText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length >= 1 && text.length <= MAX_TEXT ? text : null;
}

type Input =
  | { threadId: string; kind: "audio"; audio: Buffer; fileName: string }
  | { threadId: string; kind: "text"; text: string }
  | { error: string; code: string };

function textInput(threadId: string, value: unknown): Input {
  const text = normalizeText(value);
  if (text === null) return { code: "invalid_input", error: `text must be 1–${MAX_TEXT} characters.` };
  return { threadId, kind: "text", text };
}

async function readInput(req: IncomingMessage): Promise<Input> {
  const contentType = req.headers["content-type"] ?? "";
  const raw = await readBody(req);

  if (contentType.startsWith("multipart/form-data")) {
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
    if (!boundary) return { code: "invalid_audio", error: "multipart boundary is missing." };
    const parts = parseMultipart(raw, boundary[1] ?? boundary[2]!);
    const threadId = parts.get("thread_id")?.data.toString("utf8");
    const audio = parts.get("audio");
    const text = parts.get("text");
    if (threadId === undefined) return { code: "invalid_input", error: "thread_id is required." };
    if (audio && text) return { code: "invalid_input", error: "Send either audio or text, not both." };
    if (text) return textInput(threadId, text.data.toString("utf8"));
    if (!audio || audio.filename === null) return { code: "invalid_audio", error: "audio file is required." };
    return { threadId, kind: "audio", audio: audio.data, fileName: audio.filename };
  }

  if (contentType.startsWith("application/json")) {
    let body: { thread_id?: unknown; file_path?: unknown; text?: unknown };
    try {
      body = JSON.parse(raw.toString("utf8"));
    } catch {
      return { code: "invalid_json", error: "Body is not valid JSON." };
    }
    // Like the backend: null or a non-object body has no thread_id → 400 invalid_input.
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return { code: "invalid_input", error: "JSON requests require thread_id and file_path." };
    }
    if (typeof body.thread_id !== "string") return { code: "invalid_input", error: "thread_id is required." };
    if ("text" in body && "file_path" in body) {
      return { code: "invalid_input", error: "Send either file_path or text, not both." };
    }
    if ("text" in body) return textInput(body.thread_id, body.text);
    if (typeof body.file_path !== "string") return { code: "invalid_audio", error: "file_path is required." };
    const rel = normalize(body.file_path);
    if (isAbsolute(rel) || rel.startsWith("..")) {
      return { code: "invalid_audio", error: "file_path must be relative to the fixture directory." };
    }
    try {
      return { threadId: body.thread_id, kind: "audio", audio: await readFile(join(FIXTURE_DIR, rel)), fileName: rel };
    } catch {
      return { code: "invalid_audio", error: `file_path "${rel}" was not found.` };
    }
  }
  return { code: "unsupported_media_type", error: "Use multipart/form-data or application/json." };
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** Minimal multipart parser — plain Node, so it is unaffected by test DOM globals. */
function parseMultipart(raw: Buffer, boundary: string): Map<string, { filename: string | null; data: Buffer }> {
  const parts = new Map<string, { filename: string | null; data: Buffer }>();
  const delimiter = Buffer.from(`--${boundary}`);
  let pos = raw.indexOf(delimiter);
  while (pos !== -1) {
    const start = pos + delimiter.length;
    if (raw.subarray(start, start + 2).toString() === "--") break;
    const next = raw.indexOf(delimiter, start);
    if (next === -1) break;
    const part = raw.subarray(start + 2, next - 2); // skip leading CRLF and trailing CRLF
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd !== -1) {
      const headers = part.subarray(0, headerEnd).toString("utf8");
      const name = /name="([^"]*)"/.exec(headers)?.[1];
      const filename = /filename="([^"]*)"/.exec(headers)?.[1] ?? null;
      if (name !== undefined) parts.set(name, { filename, data: part.subarray(headerEnd + 4) });
    }
    pos = next;
  }
  return parts;
}

function isValidWav(bytes: Buffer): boolean {
  if (bytes.length < 12 || bytes.toString("latin1", 0, 4) !== "RIFF" || bytes.toString("latin1", 8, 12) !== "WAVE") return false;
  const end = bytes.readUInt32LE(4) + 8;
  if (end !== bytes.length) return false;

  let hasFormat = false;
  let pcmFrameBytes: number | null = null;
  const dataChunkSizes: number[] = [];
  let offset = 12;
  while (offset + 8 <= end) {
    const name = bytes.toString("latin1", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;
    const next = dataOffset + size + (size % 2);
    if (next > end) break;
    if (name === "fmt " && size >= 16) {
      const channels = bytes.readUInt16LE(dataOffset + 2);
      const sampleRate = bytes.readUInt32LE(dataOffset + 4);
      hasFormat = channels > 0 && sampleRate > 0;
      pcmFrameBytes = null;
      if (bytes.readUInt16LE(dataOffset) === 1) {
        const byteRate = bytes.readUInt32LE(dataOffset + 8);
        const blockAlign = bytes.readUInt16LE(dataOffset + 12);
        const bitsPerSample = bytes.readUInt16LE(dataOffset + 14);
        if (bitsPerSample === 0 || blockAlign !== channels * Math.ceil(bitsPerSample / 8) || byteRate !== sampleRate * blockAlign) return false;
        pcmFrameBytes = blockAlign;
      }
    }
    if (name === "data" && size > 0) dataChunkSizes.push(size);
    offset = next;
  }
  return hasFormat && dataChunkSizes.length > 0 && offset === end &&
    (pcmFrameBytes === null || dataChunkSizes.every((size) => size % pcmFrameBytes! === 0));
}

const steps = (names: string[]): HistoryStep[] => names.map((name) => ({ name }));
const SEND_STEPS = ["sync_contacts", "critique_draft", "send_email"];

function sentResult(threadId: string, inputKind: InputKind, transcript: string): VoiceMailResult {
  return {
    threadId,
    status: "simulated_sent",
    stopReason: null,
    recipientName: KNOWN_NAME,
    recipientEmail: "jia.seo@example.com",
    subject: "회의 안건 초안 검토 요청 (12월 9일까지)",
    body: "서지아 님께,\n\n회의 안건 초안을 검토하시고 2026년 12월 9일까지 의견을 회신해 주시면 감사하겠습니다.\n\n감사합니다.",
    dueDate: "2026-12-09",
    score: 4,
    feedback: "공손한 어조, 명확한 요청, 기한 명시를 충족합니다.",
    revisionCount: 0,
    contactChange: { kind: "matched", name: KNOWN_NAME, email: "jia.seo@example.com" },
    inputKind,
    transcript,
    reprompt: null,
  };
}

type Unclear = "unclear_input" | "recipient_missing";

function needsInput(threadId: string, inputKind: InputKind, transcript: string, reason: Unclear, attempt: number): VoiceMailResult {
  return {
    ...sentResult(threadId, inputKind, transcript),
    status: "needs_input",
    stopReason: reason,
    recipientName: null,
    recipientEmail: null,
    subject: null,
    body: null,
    dueDate: null,
    score: null,
    feedback: null,
    contactChange: null,
    reprompt: {
      questionId: `question-${attempt}`,
      question: reason === "unclear_input"
        ? "잡음 때문에 내용을 정확히 알아듣지 못했습니다. 받는 사람과 요청 내용을 글로 알려 주세요."
        : "메일을 받을 사람(수신자)이 누구인가요? 이름을 알려 주세요.",
      missing: reason === "unclear_input" ? ["recipient", "request"] : ["recipient"],
      attempt,
      maxAttempts: MAX_CLARIFICATIONS,
    },
  };
}

/** Sent run for a clear input, honouring the "review" and "retry" thread prefixes. */
function sentHistory(threadId: string, inputKind: InputKind, transcript: string, prefix: string[]): VoiceMailHistory {
  const base = sentResult(threadId, inputKind, transcript);
  if (threadId.startsWith("review")) {
    return {
      threadId,
      result: { ...base, score: 3, revisionCount: 2, feedback: "기한 표현이 모호하고 요청 문장이 깁니다." },
      steps: steps([...prefix, "sync_contacts", "critique_draft", "refine_draft",
        "critique_draft", "refine_draft", "critique_draft", "send_email"]),
    };
  }
  if (threadId.startsWith("retry")) {
    return {
      threadId,
      result: { ...base, revisionCount: 1 },
      steps: steps([...prefix, "sync_contacts", "critique_draft", "refine_draft", "critique_draft", "send_email"]),
    };
  }
  return { threadId, result: base, steps: steps([...prefix, ...SEND_STEPS]) };
}

function scenario(threadId: string, input: Exclude<Input, { error: string }>): VoiceMailHistory {
  const first = input.kind === "text" ? "process_text" : "process_audio";
  let transcript: string;
  let unclear: Unclear | null = null;
  if (input.kind === "audio") {
    const name = input.fileName.toLowerCase();
    if (name.includes("noisy")) {
      transcript = "(잡음) …회의 안건… 검토… (알아들을 수 없음) …9일까지…";
      unclear = "unclear_input";
    } else if (name.includes("missing")) {
      transcript = "회의 안건 초안 검토를 12월 9일까지 부탁드려 주세요.";
      unclear = "recipient_missing";
    } else {
      transcript = "서지아 님께 회의 안건 초안 검토를 12월 9일까지 부탁드려 주세요.";
    }
  } else {
    transcript = input.text;
    if (/잡음|noise/i.test(input.text)) unclear = "unclear_input";
    else if (!input.text.includes(KNOWN_NAME)) unclear = "recipient_missing";
  }
  if (unclear) {
    return {
      threadId,
      result: needsInput(threadId, input.kind, transcript, unclear, 1),
      steps: steps([first, "request_clarification"]),
    };
  }
  return sentHistory(threadId, input.kind, transcript, [first]);
}

/** Merge the answer with what was heard; finish, ask again, or give up after the limit. */
function applyClarification(history: VoiceMailHistory, answer: string, answered: number): VoiceMailHistory {
  const { threadId, result } = history;
  const inputKind = result.inputKind ?? "audio";
  const transcript = `${result.transcript ?? ""}\n(보충 ${answered}) ${answer}`.trim();
  const prefix = [...history.steps.map((s) => s.name), "apply_clarification"];
  if (answer.includes(KNOWN_NAME) && !/잡음|noise/i.test(answer)) {
    return sentHistory(threadId, inputKind, transcript, prefix);
  }
  if (answered >= MAX_CLARIFICATIONS) {
    return {
      threadId,
      result: {
        ...needsInput(threadId, inputKind, transcript, "recipient_missing", answered),
        status: "needs_review",
        stopReason: "clarification_exhausted",
        reprompt: null,
      },
      steps: steps(prefix),
    };
  }
  const reason: Unclear = /잡음|noise/i.test(answer) ? "unclear_input" : "recipient_missing";
  return {
    threadId,
    result: needsInput(threadId, inputKind, transcript, reason, answered + 1),
    steps: steps([...prefix, "request_clarification"]),
  };
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function error(res: ServerResponse, status: number, code: string, message: string): void {
  json(res, status, { error: { code, message } });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 8787);
  const delayMs = Number(process.env.MOCK_DELAY_MS ?? 600);
  createMockServer({ delayMs, log: console.log }).listen(port, () => {
    console.log(`mock voice-mail API on http://localhost:${port} (fixtures: ${FIXTURE_DIR})`);
  });
}
