import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { GeminiAudioAnalyzer } from "../src/adapters/outbound/gemini/GeminiAudioAnalyzer.js";
import { GeminiTextAnalyzer } from "../src/adapters/outbound/gemini/GeminiTextAnalyzer.js";
import type { MemoExtraction } from "../src/domain/VoiceMailRun.js";

const audio = new URL("../../evaluation/fixtures/known-recipient.wav", import.meta.url);
const memo = "서지아 님에게 2026년 12월 9일까지 회신을 부탁해 주세요.";
const clear = {
  transcript: memo,
  recipientName: "서지아",
  spokenEmail: null,
  request: "회신",
  dueDate: "2026-12-09",
  subject: "회신 요청",
  body: "2026년 12월 9일까지 회신 부탁드립니다.",
  uncertainFields: [],
};

function result(extraction: unknown): Response {
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] } }] });
}

describe("structured memo provider contract", () => {
  it("re-prompts about uncertain fields with the same original audio and accepts quoted evidence", async () => {
    const unclear = { ...clear, transcript: "[불명확] 님에게 회신을 부탁해 주세요.", recipientName: null, uncertainFields: ["recipient"] };
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result(unclear))
      .mockResolvedValueOnce(result({ ...clear, evidence: { recipient: "서지아", request: null, dueDate: null } }));
    const provider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
    const source = { uri: audio.href, mimeType: "audio/wav" };
    expect(await provider.analyze(source)).toMatchObject({ recipientName: null, uncertainFields: ["recipient"] });
    const context = { transcript: unclear.transcript, missing: ["recipient" as const] };
    expect(await provider.analyze(source, context)).toEqual(clear);
    const requests = transport.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(requests[1].systemInstruction.parts[0].text).toContain("Re-listen");
    expect(requests[1].contents[0].parts).toContainEqual({
      text: JSON.stringify({ priorTranscript: unclear.transcript, fieldsToVerify: ["recipient"] }),
    });
    const inline = requests.map((request) => request.contents[0].parts.find((part: { inlineData?: unknown }) => part.inlineData));
    expect(inline[0].inlineData).toEqual(inline[1].inlineData);
    expect(Buffer.from(inline[1].inlineData.data, "base64")).toEqual(await readFile(audio));
  });

  it.each(["서지아", "회신"])(
    "keeps an audio recipient unconfirmed when the supplied quote %s does not support it",
    async (quote) => {
      const transport = vi.fn<typeof fetch>().mockResolvedValue(result({
        ...clear,
        transcript: "[잡음] 님에게 회신을 부탁해 주세요.",
        evidence: { recipient: quote, request: null, dueDate: null },
      }));
      const provider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
      expect(await provider.analyze({ uri: audio.href, mimeType: "audio/wav" }, {
        transcript: "[잡음]", missing: ["recipient"],
      })).toMatchObject({ recipientName: null, uncertainFields: ["recipient"] });
    },
  );

  it("keeps a claimed action and deadline pending when the audio quote supports different details", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(result({
      ...clear,
      request: "결제",
      dueDate: "2026-12-31",
      evidence: { recipient: null, request: "회신을 부탁해 주세요.", dueDate: "2026년 12월 9일까지" },
    }));
    const provider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.analyze({ uri: audio.href, mimeType: "audio/wav" }, {
      transcript: "[불명확]", missing: ["request", "dueDate"],
    })).toMatchObject({ request: null, dueDate: null, uncertainFields: ["request", "dueDate"] });
  });

  it("does not confirm an audio deadline from a clipped quote of a rejected date", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(result({
      ...clear,
      transcript: "2026년 12월 31일까지가 아니라 2026년 12월 9일까지 회신해 주세요.",
      dueDate: "2026-12-31",
      evidence: { recipient: null, request: null, dueDate: "2026년 12월 31일까지" },
    }));
    const provider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.analyze({ uri: audio.href, mimeType: "audio/wav" }, {
      transcript: "[불명확]", missing: ["dueDate"],
    })).toMatchObject({ dueDate: null, uncertainFields: ["dueDate"] });
  });

  it.each(["2026-12-09", "2026년 12월 9일"])(
    "accepts the exact requested action and absolute date in an audio quote (%s)",
    async (date) => {
      const transcript = `서지아 님에게 ${date}까지 회신을 부탁해 주세요.`;
      const transport = vi.fn<typeof fetch>().mockResolvedValue(result({
        ...clear, transcript,
        evidence: { recipient: null, request: "회신을 부탁해 주세요.", dueDate: `${date}까지` },
      }));
      const provider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
      expect(await provider.analyze({ uri: audio.href, mimeType: "audio/wav" }, {
        transcript: "[불명확]", missing: ["request", "dueDate"],
      })).toMatchObject({ request: "회신", dueDate: "2026-12-09", uncertainFields: [] });
    },
  );

  it("does not confirm the opposite of what the audio actually requests", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(result({
      ...clear, request: "회신", transcript: "서지아 님에게 회신하지 말아 주세요.",
      evidence: { recipient: null, request: "회신", dueDate: null },
    }));
    const provider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.analyze({ uri: audio.href, mimeType: "audio/wav" }, {
      transcript: "[불명확]", missing: ["request"],
    })).toMatchObject({ request: null, uncertainFields: ["request"] });
  });

  it("accepts an explicitly requested cancellation as the action", async () => {
    const phrase = "회의를 취소해 주세요.";
    const transport = vi.fn<typeof fetch>().mockResolvedValue(result({
      ...clear, request: "회의를 취소", transcript: `서지아 님에게 ${phrase}`,
      evidence: { recipient: null, request: phrase, dueDate: null },
    }));
    const provider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.analyze({ uri: audio.href, mimeType: "audio/wav" }, {
      transcript: "[불명확]", missing: ["request"],
    })).toMatchObject({ request: "회의를 취소", uncertainFields: [] });
  });

  it("sends only typed source data and preserves the original typed message as the transcript", async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(result({ ...clear, transcript: "Provider paraphrase" }));
    const provider = new GeminiTextAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.analyze(memo)).toEqual(clear);
    const [, init] = transport.mock.calls[0]!;
    const request = JSON.parse(String(init?.body));
    expect(request.systemInstruction.parts[0].text).toContain("source data");
    expect(request.contents[0].parts).toEqual([{ text: JSON.stringify({ memo }) }]);
  });

  it("does not confirm a recipient absent from the typed source or clarification answer", async () => {
    const transport = vi.fn<typeof fetch>().mockImplementation(async () => result(clear));
    const provider = new GeminiTextAnalyzer("unused-key", "stub-model", transport);
    const previous = await provider.analyze("2026년 12월 9일까지 회신을 부탁해 주세요.");
    expect(previous).toMatchObject({ recipientName: null, uncertainFields: ["recipient"] });
    expect(await provider.clarify(previous, "아직 모르겠어요.", ["recipient"])).toMatchObject({
      recipientName: null, uncertainFields: ["recipient"],
    });
  });

  it("requires the confirmed action and deadline to be stated in the typed answer", async () => {
    const previous: MemoExtraction = {
      ...clear, transcript: "서지아 님에게 [불명확]", request: null, dueDate: null,
      uncertainFields: ["request", "dueDate"],
    };
    const answer = "2026년 12월 9일까지 회신해 주세요.";
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(result({ ...clear, request: "결제", dueDate: "2026-12-31" }))
      .mockResolvedValueOnce(result(clear));
    const provider = new GeminiTextAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.clarify(previous, answer, ["request", "dueDate"])).toMatchObject({
      request: null, dueDate: null, uncertainFields: ["request", "dueDate"],
    });
    expect(await provider.clarify(previous, answer, ["request", "dueDate"])).toMatchObject({
      request: "회신", dueDate: "2026-12-09", uncertainFields: [],
    });
  });

  it("does not take an explicitly rejected date from the first mocked Gemini response", async () => {
    const transcript = "서지아 님에게 회신을 부탁해 주세요. 마감일은 2026-12-31이 아님.";
    const proposed = { ...clear, transcript, dueDate: "2026-12-31" };
    const transport = vi.fn<typeof fetch>().mockImplementation(async () => result(proposed));
    const textProvider = new GeminiTextAnalyzer("unused-key", "stub-model", transport);
    const audioProvider = new GeminiAudioAnalyzer("unused-key", "stub-model", transport);
    const expected = { dueDate: null, uncertainFields: ["dueDate"] };
    expect(await textProvider.analyze(transcript)).toMatchObject(expected);
    expect(await audioProvider.analyze({ uri: audio.href, mimeType: "audio/wav" })).toMatchObject(expected);
  });

  it.each(["마감일은 2026-12-31이 아닙니다.", "마감일은 2026-12-31이 아님.", "The deadline isn't 2026-12-31."])(
    "does not confirm the expressly rejected date in %s",
    async (answer) => {
      const previous: MemoExtraction = { ...clear, dueDate: null, uncertainFields: ["dueDate"] };
      const transport = vi.fn<typeof fetch>().mockResolvedValue(result({ ...clear, dueDate: "2026-12-31" }));
      const provider = new GeminiTextAnalyzer("unused-key", "stub-model", transport);
      expect(await provider.clarify(previous, answer, ["dueDate"])).toMatchObject({
        dueDate: null, uncertainFields: ["dueDate"],
      });
    },
  );

  it("sends earlier extraction and the typed answer as data without adopting unasked field changes", async () => {
    const previous = { ...clear, transcript: "[잡음] 님에게 회신을 부탁해 주세요.", recipientName: null, uncertainFields: ["recipient" as const] };
    const answer = "받는 사람은 서지아입니다.";
    const transport = vi.fn<typeof fetch>().mockResolvedValue(result({
      ...clear, dueDate: "2026-12-31", request: "결제", body: "2026-12-31까지 결제 바랍니다.",
    }));
    const provider = new GeminiTextAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.clarify(previous, answer, ["recipient"])).toMatchObject({
      transcript: previous.transcript,
      recipientName: "서지아",
      request: previous.request,
      dueDate: previous.dueDate,
      body: expect.stringContaining("2026-12-09까지 회신"),
      uncertainFields: [],
    });
    const [, init] = transport.mock.calls[0]!;
    const request = JSON.parse(String(init?.body));
    expect(request.contents[0].parts).toEqual([{
      text: JSON.stringify({ previous, answer, fieldsToConfirm: ["recipient"] }),
    }]);
  });

  it("does not treat an unrelated negated action as a denial of an explicitly confirmed deadline", async () => {
    const previous: MemoExtraction = { ...clear, dueDate: null, uncertainFields: ["dueDate"] };
    const transport = vi.fn<typeof fetch>().mockResolvedValue(result(clear));
    const provider = new GeminiTextAnalyzer("unused-key", "stub-model", transport);
    expect(await provider.clarify(previous, "이전 회의는 취소하지 말고 마감일은 2026-12-09입니다.", ["dueDate"]))
      .toMatchObject({ dueDate: "2026-12-09", request: previous.request, uncertainFields: [] });
  });
});
