import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HttpVoiceMailApi } from "../src/adapters/http/HttpVoiceMailApi.js";
import { ApiError } from "../src/application/ports.js";
import { VoiceMailService } from "../src/application/VoiceMailService.js";
import { oversizedWav, startMock, wavFile } from "./helpers.js";

let mock: Awaited<ReturnType<typeof startMock>>;
let api: HttpVoiceMailApi;
let service: VoiceMailService;

beforeAll(async () => {
  mock = await startMock();
  api = new HttpVoiceMailApi(mock.baseUrl);
  service = new VoiceMailService(api);
});
afterAll(() => mock.close());

const RESULT_KEYS = [
  "threadId", "status", "stopReason", "recipientName", "recipientEmail", "subject", "body",
  "dueDate", "score", "feedback", "revisionCount", "contactChange",
  "inputKind", "transcript", "reprompt",
].sort();

async function expectApiError(p: Promise<unknown>, kind: ApiError["kind"], status: number | null) {
  const err = await p.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect((err as ApiError).kind).toBe(kind);
  expect((err as ApiError).status).toBe(status);
}

describe("HTTP contract via mock (multipart upload)", () => {
  it("known-recipient.wav → simulated_sent with every contract field", async () => {
    const result = await service.submit("c-known", await wavFile("known-recipient.wav"));
    expect(Object.keys(result).sort()).toEqual(RESULT_KEYS);
    expect(result).toMatchObject({
      threadId: "c-known", status: "simulated_sent", stopReason: null,
      recipientEmail: "jia.seo@example.com", dueDate: "2026-12-09", score: 4, revisionCount: 0,
    });
  });

  it("history returns { threadId, result, steps } with ordered named steps and the same result", async () => {
    const posted = await service.submit("c-hist", await wavFile("known-recipient.wav"));
    const history = await service.loadHistory("c-hist");
    expect(Object.keys(history).sort()).toEqual(["result", "steps", "threadId"]);
    expect(history.result).toEqual(posted);
    expect(history.steps.map((s) => s.name)).toEqual(["process_audio", "sync_contacts", "critique_draft", "send_email"]);
  });

  it("missing-recipient.wav → needs_input (reprompt for the recipient), no recipient, no send", async () => {
    const result = await service.submit("c-missing", await wavFile("missing-recipient.wav"));
    expect(result).toMatchObject({
      status: "needs_input", stopReason: "recipient_missing", inputKind: "audio",
      recipientName: null, recipientEmail: null, contactChange: null,
      reprompt: { missing: ["recipient"], attempt: 1, maxAttempts: 2 },
    });
    expect(result.reprompt?.question).toContain("수신자");
  });

  it("quality exhaustion → simulated_sent after 2 revisions (policy A, PROJECT.md Step 3)", async () => {
    const result = await service.submit("review-1", await wavFile("known-recipient.wav"));
    expect(result).toMatchObject({ status: "simulated_sent", stopReason: null, revisionCount: 2, score: 3 });
    const history = await service.loadHistory("review-1");
    expect(history.steps.map((s) => s.name)).toEqual([
      "process_audio", "sync_contacts", "critique_draft", "refine_draft",
      "critique_draft", "refine_draft", "critique_draft", "send_email",
    ]);
  });

  it("exact repeat returns the saved result; different audio on same thread → 409", async () => {
    const file = await wavFile("known-recipient.wav");
    const first = await service.submit("c-repeat", file);
    expect(await service.submit("c-repeat", file)).toEqual(first);
    await expectApiError(service.submit("c-repeat", await wavFile("missing-recipient.wav")), "conflict", 409);
  });

  it("server rejects non-WAV bytes → 400 invalid_input", async () => {
    const fake = new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])], "x.wav", { type: "audio/wav" });
    const err = await service.submit("c-bad", fake).catch((e: ApiError) => e);
    expect(err).toMatchObject({ kind: "invalid_input", status: 400, code: "invalid_audio" });
  });

  it("server rejects a RIFF/WAVE header with no fmt or data chunks", async () => {
    const bytes = new Uint8Array(20);
    bytes.set([82, 73, 70, 70]);
    new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
    bytes.set([87, 65, 86, 69], 8);
    const malformed = new File([bytes], "empty.wav", { type: "audio/wav" });
    const err = await service.submit("c-empty-wave", malformed).catch((e: ApiError) => e);
    expect(err).toMatchObject({ kind: "invalid_input", status: 400, code: "invalid_audio" });
  });

  it("audio over 10 MiB → 413 too_large, distinct from invalid input and server errors", async () => {
    const err = await service.submit("c-big", oversizedWav()).catch((e: ApiError) => e);
    expect(err).toMatchObject({ kind: "too_large", status: 413, code: "audio_too_large" });
  });

  it("unknown thread → 404 not_found, distinct from invalid input", async () => {
    await expectApiError(service.loadHistory("never-ran"), "not_found", 404);
  });

  it("provider failure → 500 server", async () => {
    await expectApiError(service.submit("boom-1", await wavFile("known-recipient.wav")), "server", 500);
  });

  it("network failure → network error", async () => {
    const offline = new VoiceMailService(new HttpVoiceMailApi("http://127.0.0.1:9"));
    await expectApiError(offline.loadHistory("x"), "network", null);
  });
});

describe("mock path-based JSON input (assignment route form)", () => {
  it("accepts a fixture-relative file_path and rejects escapes", async () => {
    const post = (file_path: string) =>
      fetch(`${mock.baseUrl}/v1/voice-mail/process`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ thread_id: `p-${file_path.length}`, file_path }),
      });
    const ok = await post("known-recipient.wav");
    expect(ok.status).toBe(200);
    expect((await ok.json()).status).toBe("simulated_sent");
    expect((await post("../../PROJECT.md")).status).toBe(400);
  });
});

describe("mock applies the backend thread_id rule", () => {
  it("accepts a 100-char id end to end and rejects a leading hyphen with 400", async () => {
    const long = "t" + "x".repeat(99);
    const result = await service.submit(long, await wavFile("known-recipient.wav"));
    expect(result.threadId).toBe(long);
    expect((await service.loadHistory(long)).threadId).toBe(long);
    const form = new FormData();
    form.append("thread_id", "-bad");
    form.append("audio", await wavFile("known-recipient.wav"), "known-recipient.wav");
    const res = await fetch(`${mock.baseUrl}/v1/voice-mail/process`, { method: "POST", body: form });
    expect(res.status).toBe(400);
  });
});

describe("stage 8 mock parity: thread_id on process and history (A8.1)", () => {
  const rawGet = (id: string) => fetch(`${mock.baseUrl}/v1/voice-mail/${encodeURIComponent(id)}/history`);
  const rawPost = async (id: string) => {
    const form = new FormData();
    form.append("thread_id", id);
    form.append("audio", await wavFile("known-recipient.wav"), "known-recipient.wav");
    return fetch(`${mock.baseUrl}/v1/voice-mail/process`, { method: "POST", body: form });
  };
  const codeOf = async (res: Response) => ((await res.json()) as { error: { code: string } }).error.code;

  it.each([101, 128])("stores and reads a %i-char id", async (n) => {
    const id = "a".repeat(n - 1) + "q";
    expect((await rawPost(id)).status).toBe(200);
    const res = await rawGet(id);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { threadId: string }).threadId).toBe(id);
  });

  it.each([["-bad"], ["a".repeat(129)]])("history and process reject %s with 400 invalid_input", async (id) => {
    const get = await rawGet(id);
    expect(get.status).toBe(400);
    expect(await codeOf(get)).toBe("invalid_input");
    const post = await rawPost(id);
    expect(post.status).toBe(400);
    expect(await codeOf(post)).toBe("invalid_input");
  });

  it("a JSON null body has no thread_id → 400 invalid_input like the backend (N3)", async () => {
    const res = await fetch(`${mock.baseUrl}/v1/voice-mail/process`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "null",
    });
    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("invalid_input");
  });

  it("a well-formed absent id → 404 thread_not_found", async () => {
    const res = await rawGet("well-formed-absent");
    expect(res.status).toBe(404);
    expect(await codeOf(res)).toBe("thread_not_found");
  });
});

describe("stage 8 config and transient model errors (A8.3)", () => {
  it("GET /v1/voice-mail/config → demo audio mode", async () => {
    expect(await service.loadAudioMode()).toBe("demo");
  });

  it("rejects a missing or unknown audioMode", async () => {
    const fake = (body: string, status = 200) =>
      new VoiceMailService(new HttpVoiceMailApi("", async () => new Response(body, { status })));
    await expectApiError(fake('{"audioMode":"fake"}').loadAudioMode(), "server", null);
    await expectApiError(fake("{}").loadAudioMode(), "server", null);
    await expectApiError(fake("oops", 500).loadAudioMode(), "server", 500);
  });

  it("429 model_rate_limited and 503 model_unavailable get their own kinds", async () => {
    const wav = await wavFile("known-recipient.wav");
    const limited = await service.submit("ratelimit-1", wav).catch((e: ApiError) => e);
    expect(limited).toMatchObject({ kind: "rate_limited", status: 429, code: "model_rate_limited" });
    const down = await service.submit("unavailable-1", wav).catch((e: ApiError) => e);
    expect(down).toMatchObject({ kind: "unavailable", status: 503, code: "model_unavailable" });
  });
});

const noisyWav = async () =>
  new File([await (await wavFile("known-recipient.wav")).arrayBuffer()], "noisy-memo.wav", { type: "audio/wav" });

describe("text input and reprompt (input-reprompt contract v1)", () => {
  it("text naming a known recipient → simulated_sent, inputKind text, transcript is the text", async () => {
    const memo = "서지아 님께 회의 안건 초안 검토를 12월 9일까지 부탁드려 주세요.";
    const result = await service.submitText("t-sent", memo);
    expect(Object.keys(result).sort()).toEqual(RESULT_KEYS);
    expect(result).toMatchObject({ status: "simulated_sent", inputKind: "text", transcript: memo, reprompt: null });
    const history = await service.loadHistory("t-sent");
    expect(history.steps.map((s) => s.name)).toEqual(["process_text", "sync_contacts", "critique_draft", "send_email"]);
  });

  it("text without a recipient → needs_input with a reprompt question and no send", async () => {
    const result = await service.submitText("t-norecipient", "회의 안건 초안 검토를 금요일까지 부탁해 주세요.");
    expect(result).toMatchObject({
      status: "needs_input", stopReason: "recipient_missing", score: null, recipientEmail: null,
      reprompt: { missing: ["recipient"], attempt: 1, maxAttempts: 2 },
    });
  });

  it("noisy audio → needs_input unclear_input with the partial transcript", async () => {
    const result = await service.submit("t-noisy", await noisyWav());
    expect(result).toMatchObject({ status: "needs_input", stopReason: "unclear_input", inputKind: "audio" });
    expect(result.transcript).toContain("알아들을 수 없음");
    expect(result.reprompt?.question).toBeTruthy();
  });

  it("a clarification naming the recipient completes the run; history records the reprompt", async () => {
    await service.submitText("t-clarify", "회의 안건 검토를 12월 9일까지 부탁드려 주세요.");
    const done = await service.clarify("t-clarify", "받는 사람은 서지아입니다.");
    expect(done).toMatchObject({ status: "simulated_sent", recipientName: "서지아", reprompt: null });
    const history = await service.loadHistory("t-clarify");
    expect(history.result).toEqual(done);
    expect(history.steps.map((s) => s.name)).toEqual([
      "process_text", "request_clarification", "apply_clarification",
      "sync_contacts", "critique_draft", "send_email",
    ]);
  });

  it("two unhelpful clarifications → needs_input attempt 2, then needs_review clarification_exhausted", async () => {
    await service.submit("t-exhaust", await noisyWav());
    const second = await service.clarify("t-exhaust", "잘 모르겠어요");
    expect(second).toMatchObject({ status: "needs_input", reprompt: { attempt: 2, maxAttempts: 2 } });
    const last = await service.clarify("t-exhaust", "글쎄요");
    expect(last).toMatchObject({ status: "needs_review", stopReason: "clarification_exhausted", reprompt: null });
    await expectApiError(service.clarify("t-exhaust", "서지아"), "conflict", 409);
  });

  // Contract: a different reply to a past question is rejected while an accepted reply is safe to replay.
  it("ties each clarification to the pending question", async () => {
    const threadId = "t-question-id";
    const first = await service.submit(threadId, await noisyWav());
    const firstId = first.reprompt?.questionId;
    expect(firstId).toBeTruthy();
    const answer = "잘 모르겠어요";
    const second = await service.clarify(threadId, answer, firstId);
    const secondId = second.reprompt?.questionId;
    expect(secondId).toBeTruthy();
    expect(secondId).not.toBe(firstId);

    const stale = await service.clarify(threadId, "수신자는 서지아입니다.", firstId).catch((e: ApiError) => e);
    expect(stale).toMatchObject({ status: 409, code: "thread_not_awaiting_input" });
    expect(await service.clarify(threadId, answer, firstId)).toEqual(second);

    const correction = "받는 사람은 서지아입니다.";
    const done = await service.clarify(threadId, correction, secondId);
    expect(done.status).toBe("simulated_sent");
    expect(await service.clarify(threadId, correction, secondId)).toEqual(done);
  });

  it("clarify errors: finished thread 409 thread_not_awaiting_input, unknown 404, bad id 400", async () => {
    await service.submitText("t-finished", "서지아 님께 보고서 검토 부탁드립니다.");
    const err = await service.clarify("t-finished", "서지아").catch((e: ApiError) => e);
    expect(err).toMatchObject({ kind: "conflict", status: 409, code: "thread_not_awaiting_input" });
    await expectApiError(service.clarify("t-never", "서지아"), "not_found", 404);
    const raw = await fetch(`${mock.baseUrl}/v1/voice-mail/-bad/clarify`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "x" }),
    });
    expect(raw.status).toBe(400);
  });

  it("text replay returns the saved result; different text or audio on the same thread → 409", async () => {
    const memo = "서지아 님께 일정 확인 부탁드립니다.";
    const first = await service.submitText("t-replay", memo);
    expect(await service.submitText("t-replay", `  ${memo}  `)).toEqual(first);
    await expectApiError(service.submitText("t-replay", "다른 내용"), "conflict", 409);
    await expectApiError(service.submit("t-replay", await wavFile("known-recipient.wav")), "conflict", 409);
  });

  it("server rejects audio+text together, blank text and text over 2000 chars with 400 invalid_input", async () => {
    const form = new FormData();
    form.append("thread_id", "t-both");
    form.append("text", "서지아");
    form.append("audio", await wavFile("known-recipient.wav"), "known-recipient.wav");
    const both = await fetch(`${mock.baseUrl}/v1/voice-mail/process`, { method: "POST", body: form });
    expect(both.status).toBe(400);
    for (const text of ["   ", "가".repeat(2001)]) {
      const res = await fetch(`${mock.baseUrl}/v1/voice-mail/process`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ thread_id: "t-badtext", text }),
      });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe("invalid_input");
    }
  });

  it("client-side: blank or too long text and blank clarification are rejected without a request", async () => {
    await expectApiError(service.submitText("t-local", "  "), "invalid_input", null);
    await expectApiError(service.submitText("t-local", "가".repeat(2001)), "invalid_input", null);
    await expectApiError(service.clarify("t-local", ""), "invalid_input", null);
  });
});

describe("client-side validation (no request sent)", () => {
  it("rejects bad thread_id, missing file, non-WAV", async () => {
    const wav = await wavFile("known-recipient.wav");
    await expectApiError(service.submit("bad id!", wav), "invalid_input", null);
    await expectApiError(service.submit("ok-1", null), "invalid_input", null);
    await expectApiError(service.submit("ok-2", new File(["x"], "a.mp3", { type: "audio/mpeg" })), "invalid_input", null);
  });
});
