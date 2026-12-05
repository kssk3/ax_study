import { mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryMailSender, ScriptedCritic } from "../src/adapters/outbound/fake/FakeAdapters.js";
import type { AudioAnalyzer } from "../src/application/ports.js";
import { buildVoiceMailApp } from "../src/bootstrap/httpApp.js";

const processUrl = "/v1/voice-mail/process";
const fixtures = join(import.meta.dirname, "../../evaluation/fixtures");
const knownAudio = "known-recipient.wav";
const historyUrl = (threadId: string) => `/v1/voice-mail/${threadId}/history`;
const applications: ReturnType<typeof buildVoiceMailApp>[] = [];

function build(options: Partial<Parameters<typeof buildVoiceMailApp>[0]> = {}) {
  const app = buildVoiceMailApp({ fixtureDirectory: fixtures, ...options });
  applications.push(app);
  return app;
}

afterEach(async () => {
  await Promise.all(applications.splice(0).map((app) => app.close()));
});

async function multipart(threadId: string, bytes: Uint8Array<ArrayBuffer>, extraThreadId?: string) {
  const form = new FormData();
  form.set("audio", new Blob([bytes], { type: "audio/wav" }), "memo.wav");
  form.set("thread_id", threadId);
  if (extraThreadId) form.append("thread_id", extraThreadId);
  const request = new Request("http://localhost", { method: "POST", body: form });
  return {
    method: "POST" as const,
    url: processUrl,
    headers: { "content-type": request.headers.get("content-type")! },
    payload: Buffer.from(await request.arrayBuffer()),
  };
}

function pcmWave() {
  const bytes = Buffer.alloc(48);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16_000, 24);
  bytes.writeUInt32LE(32_000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(4, 40);
  return bytes;
}

describe("voice-mail HTTP contract", () => {
  it("simulates dispatch at two revisions and replays the result without another evaluation or dispatch", async () => {
    const critic = new ScriptedCritic([3, 3, 3]);
    const review = vi.spyOn(critic, "review");
    const sender = new InMemoryMailSender();
    const app = build({ critic, sender });
    const threadId = "policy-a-memory";
    const post = { method: "POST" as const, url: processUrl, payload: { thread_id: threadId, file_path: knownAudio } };

    const initial = await app.inject(post);
    expect(initial.statusCode).toBe(200);
    const result = initial.json();
    expect(result).toMatchObject({ status: "simulated_sent", score: 3, revisionCount: 2, stopReason: null });

    const repeated = await app.inject(post);
    expect(repeated.statusCode).toBe(200);
    expect(repeated.json()).toEqual(result);
    expect(review).toHaveBeenCalledTimes(3);
    expect(sender.sent).toHaveLength(1);

    const history = (await app.inject(historyUrl(threadId))).json();
    expect(history.result).toEqual(result);
    expect(history.steps.map(({ name }: { name: string }) => name)).toEqual([
      "process_audio", "sync_contacts", "critique_draft", "refine_draft",
      "critique_draft", "refine_draft", "critique_draft", "send_email",
    ]);
  });

  it("processes multipart WAV and returns the same result in history with actual ordered steps", async () => {
    const app = build();
    const audio = Uint8Array.from(await readFile(join(fixtures, knownAudio)));
    const response = await app.inject(await multipart("upload-1", audio));

    expect(response.statusCode).toBe(200);
    const result = response.json();
    expect(result).toEqual({
      threadId: "upload-1",
      inputKind: "audio",
      transcript: expect.any(String),
      reprompt: null,
      status: "simulated_sent",
      stopReason: null,
      recipientName: "서지아",
      recipientEmail: "jia.seo@example.com",
      subject: expect.any(String),
      body: expect.any(String),
      dueDate: "2026-12-09",
      score: 4,
      feedback: expect.any(String),
      revisionCount: 0,
      contactChange: { kind: "matched", name: "서지아", email: "jia.seo@example.com" },
    });

    const history = await app.inject(historyUrl("upload-1"));
    expect(history.statusCode).toBe(200);
    expect(history.json()).toEqual({
      threadId: "upload-1",
      result,
      steps: ["process_audio", "sync_contacts", "critique_draft", "send_email"].map((name) => ({ name })),
    });
  });

  it("accepts a relative fixture path and preserves its clarification in history", async () => {
    const app = build();
    const response = await app.inject({
      method: "POST",
      url: processUrl,
      payload: { file_path: "missing-recipient.wav", thread_id: "review-1" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      threadId: "review-1",
      status: "needs_input",
      stopReason: "recipient_missing",
      reprompt: { missing: ["recipient"], attempt: 1 },
      recipientName: null,
      recipientEmail: null,
      score: null,
      feedback: null,
      contactChange: null,
      dueDate: "2026-12-09",
    });
    const history = await app.inject(historyUrl("review-1"));
    expect(history.json()).toMatchObject({ result: response.json(), steps: [
      { name: "process_audio" }, { name: "reprocess_audio" }, { name: "request_clarification" },
    ] });
  });

  it.each([
    { file_path: knownAudio },
    { file_path: 42, thread_id: "bad-1" },
    { file_path: knownAudio, thread_id: "not a valid id" },
    { file_path: "../README.md", thread_id: "bad-1" },
    { file_path: join(fixtures, knownAudio), thread_id: "bad-1" },
    { file_path: "missing.wav", thread_id: "bad-1" },
  ])("rejects malformed or unavailable JSON inputs: %j", async (payload) => {
    const response = await build().inject({ method: "POST", url: processUrl, payload });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: { code: "invalid_input", message: expect.any(String) } });
  });

  it("rejects a symlink that resolves outside the configured fixture directory", async () => {
    const directory = await mkdtemp(join(tmpdir(), "voice-mail-test-"));
    try {
      await symlink(join(fixtures, knownAudio), join(directory, "escape.wav"));
      const response = await build({ fixtureDirectory: directory }).inject({
        method: "POST", url: processUrl, payload: { file_path: "escape.wav", thread_id: "bad-1" },
      });
      expect(response.statusCode).toBe(400);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects non-WAV bytes even if multipart claims to contain WAV", async () => {
    const response = await build().inject(await multipart("bad-wav", Uint8Array.from([1, 2, 3])));
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("invalid_input");
  });

  it.each([
    { field: "zero bits per sample", corrupt: (bytes: Buffer) => bytes.writeUInt16LE(0, 34) },
    { field: "incorrect block alignment", corrupt: (bytes: Buffer) => bytes.writeUInt16LE(1, 32) },
    { field: "incorrect byte rate", corrupt: (bytes: Buffer) => bytes.writeUInt32LE(1, 28) },
    { field: "incomplete final PCM frame", corrupt: (bytes: Buffer) => bytes.writeUInt32LE(3, 40) },
  ])("rejects a PCM upload with $field before analysis", async ({ corrupt }) => {
    const analyze = vi.fn<AudioAnalyzer["analyze"]>();
    const app = build({ audioMode: "gemini", analyzer: { analyze } });
    const bytes = pcmWave();
    corrupt(bytes);
    const response = await app.inject(await multipart("bad-pcm", Uint8Array.from(bytes)));
    expect({ status: response.statusCode, analysisCalls: analyze.mock.calls.length }).toEqual({
      status: 400, analysisCalls: 0,
    });
    expect(response.json().error.code).toBe("invalid_input");
    expect((await app.inject(historyUrl("bad-pcm"))).statusCode).toBe(404);
  });

  it("rejects an unregistered but valid WAV in demo mode without simulating a send", async () => {
    const sender = new InMemoryMailSender();
    const app = build({ sender });
    const response = await app.inject(await multipart("not-a-demo-sample", Uint8Array.from(pcmWave())));
    expect({ status: response.statusCode, dispatches: sender.sent.length }).toEqual({
      status: 400, dispatches: 0,
    });
    expect(response.json().error.code).toBe("invalid_input");
    expect((await app.inject(historyUrl("not-a-demo-sample"))).statusCode).toBe(404);
  });

  it("allows an arbitrary valid PCM WAV to reach an injected non-demo analyzer", async () => {
    const analyze = vi.fn<AudioAnalyzer["analyze"]>(async () => ({
      transcript: "A review request with no recipient", recipientName: null, spokenEmail: null,
      request: "Review the agenda", dueDate: null, subject: "Review", body: "Please review the agenda.",
    }));
    const app = build({ audioMode: "gemini", analyzer: { analyze } });
    const response = await app.inject(await multipart("valid-pcm", Uint8Array.from(pcmWave())));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "needs_input", stopReason: "recipient_missing" });
    expect(analyze).toHaveBeenCalledTimes(2);
  });

  it("reports the server's configured audio mode without running an analyzer", async () => {
    const analyze = vi.fn<AudioAnalyzer["analyze"]>();
    const demo = await build().inject("/v1/voice-mail/config");
    const gemini = await build({ audioMode: "gemini", analyzer: { analyze } }).inject("/v1/voice-mail/config");
    expect([demo.statusCode, gemini.statusCode]).toEqual([200, 200]);
    expect(demo.json()).toEqual({ audioMode: "demo" });
    expect(gemini.json()).toEqual({ audioMode: "gemini" });
    expect(analyze).not.toHaveBeenCalled();
  });

  it("rejects duplicate thread_id fields as malformed input", async () => {
    const audio = Uint8Array.from(await readFile(join(fixtures, knownAudio)));
    const response = await build().inject(await multipart("duplicate", audio, "extra"));
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("invalid_input");
  });

  it.each([100, 101, 128])("stores and looks up a %i-character thread_id", async (length) => {
    const app = build();
    const threadId = "A1._-".padEnd(length, "x");
    const post = await app.inject({
      method: "POST", url: processUrl, payload: { file_path: knownAudio, thread_id: threadId },
    });
    const get = await app.inject(historyUrl(threadId));
    expect({ post: post.statusCode, get: get.statusCode }).toEqual({ post: 200, get: 200 });
    expect(post.json()).toMatchObject({ threadId, status: "simulated_sent" });
    expect(get.json()).toMatchObject({ threadId, result: post.json() });
  });

  it.each([
    { reason: "a length over the limit", threadId: "A".repeat(129) },
    { reason: "an invalid leading character", threadId: "-bad" },
  ])("rejects thread_id on both routes when it has $reason", async ({ threadId }) => {
    const app = build();
    const post = await app.inject({
      method: "POST", url: processUrl, payload: { file_path: knownAudio, thread_id: threadId },
    });
    const get = await app.inject(historyUrl(threadId));
    expect({ post: post.statusCode, get: get.statusCode }).toEqual({ post: 400, get: 400 });
    expect(post.json().error.code).toBe("invalid_input");
    expect(get.json().error.code).toBe("invalid_input");
  });

  it("returns a distinct error for an unknown, well-formed 128-character thread_id", async () => {
    const response = await build().inject(historyUrl("unknown-1".padEnd(128, "x")));
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("thread_not_found");
  });

  it("reuses the completed result for the same audio across transports and rejects different audio", async () => {
    const app = build();
    const threadId = "retry-1".padEnd(128, "x");
    const initial = await app.inject({
      method: "POST", url: processUrl, payload: { file_path: knownAudio, thread_id: threadId },
    });
    const audio = Uint8Array.from(await readFile(join(fixtures, knownAudio)));
    const repeated = await app.inject(await multipart(threadId, audio));
    expect(initial.statusCode).toBe(200);
    expect(repeated.statusCode).toBe(200);
    expect(repeated.json()).toEqual(initial.json());

    const conflicting = await app.inject({
      method: "POST", url: processUrl, payload: { file_path: "missing-recipient.wav", thread_id: threadId },
    });
    expect(conflicting.statusCode).toBe(409);
    expect(conflicting.json().error.code).toBe("thread_conflict");
  });

  it("rejects overlap while the first request for the thread is executing", async () => {
    let signalStarted!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => { signalStarted = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const analyzer: AudioAnalyzer = {
      async analyze() {
        signalStarted();
        await gate;
        return {
          transcript: "음성 메모", recipientName: "서지아", request: "검토", dueDate: "2026-12-09",
          spokenEmail: null, subject: "검토 요청", body: "검토 부탁드립니다.",
        };
      },
    };
    const app = build({ analyzer });
    const request = { method: "POST" as const, url: processUrl, payload: { file_path: knownAudio, thread_id: "overlap" } };
    const first = app.inject(request).then((result) => result);
    const progress = await Promise.race([started.then(() => null), first]);
    expect(progress).toBeNull();

    try {
      const overlapping = await app.inject(request);
      expect(overlapping.statusCode).toBe(409);
    } finally {
      release();
    }
    expect((await first).statusCode).toBe(200);
  });

  it("permits preflight requests from the configured frontend origin", async () => {
    const response = await build({ webOrigins: ["http://localhost:5173"] }).inject({
      method: "OPTIONS",
      url: processUrl,
      headers: { origin: "http://localhost:5173", "access-control-request-method": "POST" },
    });
    expect(response.statusCode).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });
});
