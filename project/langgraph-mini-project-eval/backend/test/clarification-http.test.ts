import { join } from "node:path";
import { MemorySaver } from "@langchain/langgraph";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryContactRepository, InMemoryMailSender, ScriptedCritic } from "../src/adapters/outbound/fake/FakeAdapters.js";
import { GeminiAudioAnalyzer } from "../src/adapters/outbound/gemini/GeminiAudioAnalyzer.js";
import { GeminiTextAnalyzer } from "../src/adapters/outbound/gemini/GeminiTextAnalyzer.js";
import { VoiceMailModelError } from "../src/application/VoiceMailModelError.js";
import type { TextAnalyzer } from "../src/application/ports.js";
import { buildVoiceMailApp, demoContact, type VoiceMailAppOptions } from "../src/bootstrap/httpApp.js";
import type { MemoExtraction } from "../src/domain/VoiceMailRun.js";

const fixtureDirectory = join(import.meta.dirname, "../../evaluation/fixtures");
const processUrl = "/v1/voice-mail/process";
const history = (threadId: string) => `/v1/voice-mail/${threadId}/history`;
const clarify = (threadId: string) => `/v1/voice-mail/${threadId}/clarify`;
const clear: MemoExtraction = {
  transcript: "서지아 님께 회의 안건을 2026-12-09까지 검토해 달라고 메일 보내 주세요.",
  recipientName: "서지아",
  spokenEmail: null,
  request: "회의 안건 검토",
  dueDate: "2026-12-09",
  subject: "회의 안건 검토 요청",
  body: "2026-12-09까지 회의 안건을 검토해 주세요.",
};
const noisy: MemoExtraction = {
  ...clear, transcript: "(잡음) 님께 회의 안건 검토를 부탁해 주세요.",
  recipientName: "근거가 약한 이름", uncertainFields: ["recipient"],
};
const apps: ReturnType<typeof buildVoiceMailApp>[] = [];
const build = (options: Partial<VoiceMailAppOptions> = {}) => {
  const app = buildVoiceMailApp({ fixtureDirectory, ...options });
  apps.push(app);
  return app;
};
const textAnalyzer: TextAnalyzer = {
  analyze: async (text) => ({ ...clear, transcript: text }),
  clarify: async (previous, text) => text.includes("서지아")
    ? { ...previous, recipientName: "서지아", spokenEmail: null, uncertainFields: [] }
    : previous,
};

afterEach(async () => { await Promise.all(apps.splice(0).map((app) => app.close())); });

describe("memo input and clarification HTTP contract", () => {
  const deniedRecipient = "수신자는 미정(park@example.org) 아닙니다.";
  const deniedDeadline = "마감일은 2026-12-31이 아니라고요.";
  const proposedRecipient = { recipientName: "미정", spokenEmail: "park@example.org" };
  const confirmedRequest = "회의 안건을 검토해 주세요.";
  const proposed = { ...clear, transcript: "", request: confirmedRequest, uncertainFields: [] };
  const commonDraft = { ...proposed, dueDate: "2026-12-31", body: "2026-12-31까지 회의 안건을 검토해 주세요." };
  const providerResult = (value: unknown) => Response.json({
    candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
  });

  it.each([
    proposedRecipient,
    { recipientName: "미정", spokenEmail: null },
    { recipientName: "서지아", spokenEmail: "park@example.org" },
  ])("keeps a recipient rejected in the typed source pending when either proposed field matches ($recipientName, $spokenEmail)", async (recipient) => {
    const contacts = new InMemoryContactRepository([demoContact]);
    const sender = new InMemoryMailSender();
    const memo = `${deniedRecipient} 서지아에게 2026-12-31까지 ${confirmedRequest}`;
    const transport = vi.fn<typeof fetch>().mockResolvedValue(providerResult({ ...commonDraft, ...recipient }));
    const app = build({ contacts, sender, textAnalyzer: new GeminiTextAnalyzer("unused-key", "stub", transport) });
    const reply = await app.inject({ method: "POST", url: processUrl, payload: { thread_id: "gemini-recipient", text: memo } });
    expect(reply.json()).toMatchObject({
      status: "needs_input", dueDate: "2026-12-31", recipientEmail: null, reprompt: { missing: ["recipient"] },
    });
    expect(contacts.all()).toEqual([demoContact]);
    expect(sender.sent).toHaveLength(0);
  });

  it.each([deniedRecipient, "미정(park@example.org)이 아니라고요."])(
    "keeps a Gemini recipient correction pending until the answer affirms the recipient (%s)", async (denial) => {
    const contacts = new InMemoryContactRepository([demoContact]);
    const sender = new InMemoryMailSender();
    const correct = { ...commonDraft, ...proposedRecipient };
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(providerResult({ ...commonDraft, recipientName: null }))
      .mockResolvedValueOnce(providerResult(correct))
      .mockResolvedValueOnce(providerResult(correct));
    const app = build({ contacts, sender, textAnalyzer: new GeminiTextAnalyzer("unused-key", "stub", transport) });
    const thread_id = "gemini-recipient-reply";
    const first = (await app.inject({
      method: "POST", url: processUrl, payload: { thread_id, text: `2026-12-31까지 ${confirmedRequest}` },
    })).json();
    const reply = (text: string, questionId: string) => app.inject({
      method: "POST", url: clarify(thread_id), payload: { text, questionId },
    });
    const denied = (await reply(denial, first.reprompt.questionId)).json();
    expect(denied).toMatchObject({ status: "needs_input", recipientEmail: null, dueDate: "2026-12-31" });
    expect(contacts.all()).toEqual([demoContact]);
    expect(sender.sent).toHaveLength(0);
    const affirmative = await reply("수신자는 미정(park@example.org)입니다.", denied.reprompt.questionId);
    expect(affirmative.json()).toMatchObject({ status: "simulated_sent", recipientEmail: "park@example.org" });
    expect(sender.sent).toHaveLength(1);
  });

  it("does not allow an audio retry to confirm the recipient explicitly rejected by the first transcript", async () => {
    const contacts = new InMemoryContactRepository([demoContact]);
    const sender = new InMemoryMailSender();
    const first = { ...commonDraft, ...proposedRecipient, transcript: `${deniedRecipient} 2026-12-31까지 ${confirmedRequest}` };
    const retry = { ...first, transcript: `수신자는 미정(park@example.org)입니다. ${confirmedRequest}`,
      evidence: { recipient: "미정(park@example.org)", request: null, dueDate: null } };
    const transport = vi.fn<typeof fetch>().mockResolvedValueOnce(providerResult(first)).mockResolvedValueOnce(providerResult(retry));
    const app = build({ contacts, sender, analyzer: new GeminiAudioAnalyzer("unused-key", "stub", transport) });
    const mail = await app.inject({
      method: "POST", url: processUrl, payload: { thread_id: "gemini-audio-recipient", file_path: "known-recipient.wav" },
    });
    expect(mail.json()).toMatchObject({
      status: "needs_input", recipientName: null, recipientEmail: null, dueDate: "2026-12-31",
      reprompt: { missing: ["recipient"] },
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(contacts.all()).toEqual([demoContact]);
    expect(sender.sent).toHaveLength(0);
  });

  it("asks for a date in demo on 아니라고요 and preserves the unrelated request", async () => {
    const app = build();
    const denied = await app.inject({ method: "POST", url: processUrl, payload: {
      thread_id: "demo-denial-polite", text: `서지아 님에게 ${confirmedRequest} ${deniedDeadline}`,
    } });
    expect(denied.json()).toMatchObject({ status: "needs_input", dueDate: null, reprompt: { missing: ["dueDate"] } });
  });

  it.each(["2026-12-31", null])("blocks a Gemini draft with the denied date even if the structured deadline is %s", async (dueDate) => {
    const sender = new InMemoryMailSender();
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(providerResult({ ...commonDraft, dueDate }))
      .mockResolvedValueOnce(providerResult(commonDraft))
      .mockResolvedValueOnce(providerResult({
        ...commonDraft, dueDate: "2026-12-09", body: `2026년 12월 31일과 2026-12-09까지 ${confirmedRequest}`,
      }));
    const app = build({ sender, textAnalyzer: new GeminiTextAnalyzer("unused-key", "stub", transport) });
    const thread_id = "gemini-body-only-deadline";
    const first = (await app.inject({ method: "POST", url: processUrl, payload: {
      thread_id, text: `서지아 님에게 ${confirmedRequest} ${deniedDeadline}`,
    } })).json();
    expect(first).toMatchObject({ status: "needs_input", dueDate: null, reprompt: { missing: ["dueDate"] } });
    expect(sender.sent).toHaveLength(0);
    const reply = (text: string, questionId: string) => app.inject({
      method: "POST", url: clarify(thread_id), payload: { text, questionId },
    });
    const denied = (await reply(deniedDeadline, first.reprompt.questionId)).json();
    expect(denied).toMatchObject({ status: "needs_input", dueDate: null });
    expect(sender.sent).toHaveLength(0);
    const corrected = (await reply("마감일은 2026-12-09입니다.", denied.reprompt.questionId)).json();
    expect(corrected).toMatchObject({ status: "simulated_sent", dueDate: "2026-12-09" });
    expect(corrected.body).toContain("2026-12-09");
    expect(corrected.body).not.toMatch(/2026-12-31|2026년 12월 31일/u);
  });

  it.each(["2026-12-09", "2026-12-31"])(
    "uses only the confirmed deadline %s after an earlier clarification rejected Dec 31", async (confirmedDate) => {
      const sender = new InMemoryMailSender();
      const initial: MemoExtraction = { ...commonDraft, dueDate: null, body: confirmedRequest, uncertainFields: ["dueDate"] };
      const prefixedDate = confirmedDate === "2026-12-31" ? "" : "2026-12-31 및 ";
      const transport = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(providerResult(initial))
        .mockResolvedValueOnce(providerResult(commonDraft))
        .mockResolvedValueOnce(providerResult({
          ...commonDraft, dueDate: confirmedDate, body: `${prefixedDate}${confirmedDate}까지 ${confirmedRequest}`,
        }));
      const options = {
        sender, textAnalyzer: new GeminiTextAnalyzer("unused-key", "stub", transport), checkpointer: new MemorySaver(),
      };
      const app = build(options);
      const thread_id = "gemini-prior-rejected-deadline";
      const first = (await app.inject({
        method: "POST", url: processUrl, payload: {
          thread_id, text: `서지아 님에게 ${confirmedRequest} 마감일은 미정입니다.`,
        },
      })).json();
      expect(first).toMatchObject({ status: "needs_input", dueDate: null, reprompt: { missing: ["dueDate"] } });
      expect(sender.sent).toHaveLength(0);
      const reply = (text: string, questionId: string) => app.inject({
        method: "POST", url: clarify(thread_id), payload: { text, questionId },
      });
      const denied = (await reply(deniedDeadline, first.reprompt.questionId)).json();
      expect(denied).toMatchObject({ status: "needs_input", dueDate: null, reprompt: { missing: ["dueDate"] } });
      expect(sender.sent).toHaveLength(0);
      const resumed = build(options);
      expect((await resumed.inject(history(thread_id))).json().result).toEqual(denied);
      const corrected = (await resumed.inject({
        method: "POST", url: clarify(thread_id), payload: {
          text: `마감일은 ${confirmedDate}입니다.`, questionId: denied.reprompt.questionId,
        },
      })).json();
      expect(corrected).toMatchObject({ status: "simulated_sent", dueDate: confirmedDate });
      expect(corrected.body).toContain(confirmedDate);
      if (confirmedDate !== "2026-12-31") expect(corrected.body).not.toContain("2026-12-31");
      expect(sender.sent).toHaveLength(1);
      expect(sender.sent[0]?.body).toBe(corrected.body);
      const finalRequest = JSON.parse(String(transport.mock.calls[2]?.[1]?.body));
      expect(finalRequest.contents[0].parts[0].text).not.toContain(deniedDeadline);
    },
  );

  it("does not let a reanalysis that omits an earlier explicit date rejection confirm the same date", async () => {
    const sender = new InMemoryMailSender();
    const first = { ...commonDraft, transcript: `서지아에게 ${confirmedRequest} 마감일은 2026-12-31이 아님.` };
    const retry = { ...first, transcript: `서지아에게 2026-12-31까지 ${confirmedRequest}`,
      evidence: { recipient: null, request: null, dueDate: "2026-12-31까지" } };
    const transport = vi.fn<typeof fetch>().mockResolvedValueOnce(providerResult(first)).mockResolvedValueOnce(providerResult(retry));
    const app = build({ sender, analyzer: new GeminiAudioAnalyzer("unused-key", "stub", transport) });
    const mail = await app.inject({
      method: "POST", url: processUrl, payload: { thread_id: "gemini-audio-date", file_path: "known-recipient.wav" },
    });
    expect(mail.json()).toMatchObject({
      status: "needs_input", dueDate: null, recipientName: "서지아", reprompt: { missing: ["dueDate"] },
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(sender.sent).toHaveLength(0);
  });

  it("asks for a date when the memo explicitly rejects its proposed deadline", async () => {
    const sender = new InMemoryMailSender();
    const app = build({ sender });
    const pending = await app.inject({
      method: "POST", url: processUrl, payload: {
        thread_id: "denied-deadline",
        text: "서지아 님에게 회의 안건을 검토해 주세요. 마감일은 2026-12-31이 아님.",
      },
    });
    expect(pending.json()).toMatchObject({
      status: "needs_input", dueDate: null, reprompt: { missing: ["dueDate"] },
    });
    expect(sender.sent).toHaveLength(0);
    const questionId = pending.json().reprompt.questionId;
    const repeatDenial = await app.inject({
      method: "POST", url: clarify("denied-deadline"),
      payload: { text: "마감일은 2026-12-31이 아님.", questionId },
    });
    expect(repeatDenial.json()).toMatchObject({ status: "needs_input", dueDate: null });
    expect(sender.sent).toHaveLength(0);
    const corrected = await app.inject({
      method: "POST", url: clarify("denied-deadline"), payload: {
        text: "2026-12-09입니다.", questionId: repeatDenial.json().reprompt.questionId,
      },
    });
    expect(corrected.json()).toMatchObject({ status: "simulated_sent", dueDate: "2026-12-09" });
    expect(corrected.json().body).not.toContain("2026-12-31");
  });

  it("does not send a rejected date when the alternative has the only deadline marker", async () => {
    const app = build();
    const response = await app.inject({
      method: "POST", url: processUrl, payload: {
        thread_id: "deadline-contrast",
        text: "서지아 님에게 2026-12-31 말고 2026-12-09까지 회의 안건을 검토해 주세요.",
      },
    });
    expect(response.json()).toMatchObject({
      status: "needs_input", dueDate: null, reprompt: { missing: ["dueDate"] },
    });
    const corrected = await app.inject({
      method: "POST", url: clarify("deadline-contrast"), payload: {
        text: "마감일은 2026-12-09까지입니다.", questionId: response.json().reprompt.questionId,
      },
    });
    expect(corrected.json()).toMatchObject({ status: "simulated_sent", dueDate: "2026-12-09" });
    expect(corrected.json().body).not.toContain("2026-12-31");
  });

  it("keeps a meeting reference without a deadline marker out of the deadline field", async () => {
    const app = build();
    const response = await app.inject({
      method: "POST", url: processUrl, payload: {
        thread_id: "meeting-reference-contrast",
        text: "서지아 님에게 2026-12-31이 아닌 2026-12-09 회의 자료를 검토해 주세요.",
      },
    });
    expect(response.json()).toMatchObject({ status: "simulated_sent", dueDate: null });
    expect(response.json().body).toContain("2026-12-09 회의 자료");
  });

  it("keeps a denied recipient out of the address book until the user confirms a recipient", async () => {
    const contacts = new InMemoryContactRepository([demoContact]);
    const sender = new InMemoryMailSender();
    const app = build({ contacts, sender });
    const pending = await app.inject({
      method: "POST", url: processUrl, payload: {
        thread_id: "denied-recipient",
        text: "수신자는 미정(park@example.org) 아닙니다. 2026-12-31까지 회의 안건을 검토해 주세요.",
      },
    });
    expect(pending.json()).toMatchObject({
      status: "needs_input", recipientName: null, recipientEmail: null, dueDate: "2026-12-31",
      reprompt: { missing: ["recipient"] },
    });
    expect(contacts.all()).toEqual([demoContact]);
    expect(sender.sent).toHaveLength(0);
    const repeatDenial = await app.inject({
      method: "POST", url: clarify("denied-recipient"), payload: {
        text: "받는 사람은 김민지(minji@example.com)가 아닙니다.",
        questionId: pending.json().reprompt.questionId,
      },
    });
    expect(repeatDenial.json()).toMatchObject({ status: "needs_input", recipientEmail: null });
    expect(contacts.all()).toEqual([demoContact]);
    expect(sender.sent).toHaveLength(0);
    const corrected = await app.inject({
      method: "POST", url: clarify("denied-recipient"), payload: {
        text: "수신자는 미정(park@example.org)입니다.",
        questionId: repeatDenial.json().reprompt.questionId,
      },
    });
    expect(corrected.json()).toMatchObject({
      status: "simulated_sent", recipientName: "미정", recipientEmail: "park@example.org", dueDate: "2026-12-31",
    });
    expect(corrected.json().body).toContain("회의 안건을 검토");
    expect(corrected.json().body).not.toContain("아닙니다");
    expect(sender.sent).toHaveLength(1);
  });

  it("processes normalized text without audio and reuses the stored result", async () => {
    const analyze = vi.fn(async () => clear);
    const sender = new InMemoryMailSender();
    const app = build({ textAnalyzer, analyzer: { analyze }, sender });
    const payload = { thread_id: "typed-1", text: `  ${clear.transcript}  ` };
    const result = await app.inject({ method: "POST", url: processUrl, payload });
    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({ status: "simulated_sent", inputKind: "text", dueDate: clear.dueDate });
    const replay = await app.inject({ method: "POST", url: processUrl, payload: { ...payload, text: clear.transcript } });
    const saved = await app.inject(history(payload.thread_id));
    expect(replay.json()).toEqual(result.json());
    expect(saved.json().result).toEqual(result.json());
    expect(saved.json().steps).toContainEqual({ name: "process_text" });
    expect(sender.sent).toHaveLength(1);
    expect(analyze).not.toHaveBeenCalled();
  });

  it("re-analyzes an unclear WAV once and continues if the new evidence agrees", async () => {
    const analyze = vi.fn().mockResolvedValueOnce(noisy).mockResolvedValueOnce(clear);
    const app = build({ analyzer: { analyze }, textAnalyzer });
    const result = await app.inject({
      method: "POST", url: processUrl, payload: { thread_id: "retry-noisy", file_path: "known-recipient.wav" },
    });
    expect(result.json()).toMatchObject({ status: "simulated_sent", recipientName: clear.recipientName });
    expect(analyze).toHaveBeenCalledTimes(2);
    expect(analyze.mock.calls[1]?.[0]).toEqual(analyze.mock.calls[0]?.[0]);
    expect(analyze.mock.calls[1]?.[1]).toMatchObject({ missing: ["recipient"], transcript: noisy.transcript });
  });

  it("pauses unsafe audio before side effects and applies a corrected reply only once", async () => {
    const analyze = vi.fn(async () => noisy);
    const sender = new InMemoryMailSender();
    const contacts = new InMemoryContactRepository([demoContact]);
    const critic = new ScriptedCritic([4]);
    const upsert = vi.spyOn(contacts, "upsert");
    const review = vi.spyOn(critic, "review");
    const app = build({ analyzer: { analyze }, contacts, critic, sender, textAnalyzer });
    const threadId = "paused-noisy";
    const original = { thread_id: threadId, file_path: "known-recipient.wav" };
    const pending = await app.inject({ method: "POST", url: processUrl, payload: original });
    expect(pending.json()).toMatchObject({
      status: "needs_input", transcript: noisy.transcript,
      reprompt: { missing: ["recipient"], attempt: 1, questionId: expect.any(String) },
    });
    expect((await app.inject(history(threadId))).json().result).toEqual(pending.json());
    expect((await app.inject({ method: "POST", url: processUrl, payload: original })).json()).toEqual(pending.json());
    expect(analyze).toHaveBeenCalledTimes(2);
    expect(upsert).not.toHaveBeenCalled();
    expect(review).not.toHaveBeenCalled();
    expect(sender.sent).toHaveLength(0);
    const reply = { method: "POST" as const, url: clarify(threadId), payload: {
      text: "서지아입니다.", questionId: pending.json().reprompt.questionId,
    } };
    const finished = await app.inject(reply);
    expect(finished.json()).toMatchObject({ status: "simulated_sent", threadId, recipientName: "서지아" });
    expect((await app.inject(reply)).json()).toEqual(finished.json());
    expect((await app.inject(history(threadId))).json().result).toEqual(finished.json());
    expect(analyze).toHaveBeenCalledTimes(2);
    expect(sender.sent).toHaveLength(1);
  });

  it("holds after two incomplete answers and rejects stale or conflicting corrections", async () => {
    const app = build({ analyzer: { analyze: async () => noisy }, textAnalyzer });
    const threadId = "exhausted-noisy";
    const first = (await app.inject({
      method: "POST", url: processUrl, payload: { thread_id: threadId, file_path: "known-recipient.wav" },
    })).json();
    expect(first).toMatchObject({ status: "needs_input" });
    const submit = (text: string, questionId: string) => app.inject({
      method: "POST", url: clarify(threadId), payload: { text, questionId },
    });
    const second = await submit("잘 모르겠습니다.", first.reprompt.questionId);
    expect(second.json()).toMatchObject({ status: "needs_input", reprompt: { attempt: 2 } });
    expect((await submit("잘 모르겠습니다.", first.reprompt.questionId)).json()).toEqual(second.json());
    expect((await submit("서지아입니다.", first.reprompt.questionId)).statusCode).toBe(409);
    const exhausted = await submit("확인할 수 없습니다.", second.json().reprompt.questionId);
    expect(exhausted.json()).toMatchObject({ status: "needs_review", stopReason: "clarification_exhausted" });
  });

  it("asks for confirmation when second audio inference conflicts with a reliable first field", async () => {
    const first: MemoExtraction = { ...clear, request: null };
    const alternate: MemoExtraction = { ...clear, recipientName: "홍길동", spokenEmail: "hong@example.org" };
    const analyze = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(alternate);
    const contacts = new InMemoryContactRepository([demoContact]);
    const app = build({ analyzer: { analyze }, contacts, textAnalyzer });
    const response = await app.inject({
      method: "POST", url: processUrl, payload: { thread_id: "audio-conflict", file_path: "known-recipient.wav" },
    });
    expect(response.json()).toMatchObject({
      status: "needs_input", stopReason: "unclear_input", reprompt: { missing: ["recipient"] },
    });
    expect(contacts.all()).toEqual([demoContact]);
  });

  it("uses the available transcript if one reanalysis fails without retrying again", async () => {
    const providerError = new VoiceMailModelError("unavailable", "Temporary provider outage");
    const analyze = vi.fn().mockResolvedValueOnce(noisy).mockRejectedValueOnce(providerError);
    const app = build({ analyzer: { analyze }, textAnalyzer });
    const response = await app.inject({
      method: "POST", url: processUrl, payload: { thread_id: "audio-reprompt-failure", file_path: "known-recipient.wav" },
    });
    expect(response.json()).toMatchObject({ status: "needs_input", transcript: noisy.transcript });
    expect(analyze).toHaveBeenCalledTimes(2);
  });

  it("does not consume a clarification failed by the provider and applies the next submitted answer", async () => {
    const correct = vi.fn<TextAnalyzer["clarify"]>()
      .mockRejectedValueOnce(new VoiceMailModelError("rate_limited", "Temporary provider quota"))
      .mockImplementation(textAnalyzer.clarify);
    const app = build({ analyzer: { analyze: async () => noisy }, textAnalyzer: { ...textAnalyzer, clarify: correct } });
    const threadId = "retry-answer";
    const initial = await app.inject({
      method: "POST", url: processUrl, payload: { thread_id: threadId, file_path: "known-recipient.wav" },
    });
    const send = (text: string) => app.inject({
      method: "POST", url: clarify(threadId), payload: { text, questionId: initial.json().reprompt.questionId },
    });
    expect((await send("홍길동입니다.")).statusCode).toBe(429);
    expect((await app.inject(history(threadId))).json().result).toEqual(initial.json());
    const success = await send("서지아입니다.");
    expect(correct.mock.calls[1]?.[1]).toBe("서지아입니다.");
    expect(success.json()).toMatchObject({ status: "simulated_sent", recipientName: "서지아" });
  });

  it("accepts text-only multipart and rejects a multipart body containing both sources", async () => {
    const app = build({ textAnalyzer });
    const send = async (form: FormData) => {
      const request = new Request("http://localhost", { method: "POST", body: form });
      return app.inject({
        method: "POST", url: processUrl, headers: { "content-type": request.headers.get("content-type")! },
        payload: Buffer.from(await request.arrayBuffer()),
      });
    };
    const form = new FormData();
    form.set("thread_id", "multipart-text");
    form.set("text", clear.transcript);
    expect((await send(form)).json()).toMatchObject({ status: "simulated_sent", inputKind: "text" });
    form.set("audio", new Blob(["wav"], { type: "audio/wav" }), "memo.wav");
    const rejected = await send(form);
    expect(rejected.statusCode).toBe(400);
    expect(rejected.json().error.code).toBe("invalid_input");
  });

  it("rejects mixed input and prevents reusing a pending thread for a different source", async () => {
    const app = build({ analyzer: { analyze: async () => noisy }, textAnalyzer });
    const threadId = "different-source";
    const post = (payload: object) => app.inject({ method: "POST", url: processUrl, payload });
    expect((await post({ thread_id: threadId, file_path: "known-recipient.wav", text: clear.transcript })).statusCode).toBe(400);
    expect((await post({ thread_id: threadId, file_path: "known-recipient.wav" })).json().status).toBe("needs_input");
    expect((await post({ thread_id: threadId, text: clear.transcript })).statusCode).toBe(409);
  });
});
