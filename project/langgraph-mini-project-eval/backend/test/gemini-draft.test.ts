import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { GeminiDraftQuality } from "../src/adapters/outbound/gemini/GeminiDraftQuality.js";
import type { DraftReviewInput } from "../src/application/ports.js";
import { buildVoiceMailApp } from "../src/bootstrap/httpApp.js";

const incomplete: DraftReviewInput = {
  draft: { subject: "회의 안건 초안 검토 요청", body: "가능한 한 빨리 검토하고 의견을 보내주세요." },
  recipientName: "서지아",
  request: "회의 안건 초안을 검토하고 의견을 회신해 주세요.",
  dueDate: "2026-12-09",
};
const feedback = "원래 마감일 2026-12-09를 본문에 명시하세요.";
const revised = {
  subject: "회의 안건 초안 검토 요청",
  body: "서지아 님, 2026-12-09까지 회의 안건 초안을 검토하고 의견을 회신해 주시면 감사하겠습니다.",
};

function modelResponse(value: unknown): Response {
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });
}

function userFields(init: RequestInit | undefined): unknown {
  return JSON.parse(JSON.parse(String(init?.body)).contents[0].parts[0].text);
}

describe("Gemini draft quality", () => {
  it("reviews the draft against the source request and date", async () => {
    const transport = vi.fn<typeof fetch>(async () => modelResponse({ score: 3, feedback }));
    const quality = new GeminiDraftQuality("test-key", "test-model", transport);

    await expect(quality.review(incomplete)).resolves.toEqual({ score: 3, feedback });
    expect(userFields(transport.mock.calls[0]?.[1])).toEqual(incomplete);
  });

  it.each([{ score: 6, feedback }, { score: 4.5, feedback }, { score: 4, feedback: " " }])(
    "rejects invalid review output %j",
    async (answer) => {
      const quality = new GeminiDraftQuality("test-key", "test-model", async () => modelResponse(answer));
      await expect(quality.review(incomplete)).rejects.toThrow("Gemini returned an invalid draft review.");
    },
  );

  it("rewrites the draft using the previous feedback and the original memo facts", async () => {
    const transport = vi.fn<typeof fetch>(async () => modelResponse(revised));
    const quality = new GeminiDraftQuality("test-key", "test-model", transport);

    await expect(quality.refine({ ...incomplete, feedback })).resolves.toEqual(revised);
    expect(userFields(transport.mock.calls[0]?.[1])).toEqual({ ...incomplete, feedback });
  });

  it.each([
    "검토 의견을 보내주세요.",
    "2026-12-10까지 검토 의견을 보내주세요.",
    "2026년 12월 10일까지 검토 의견을 보내주세요.",
  ])("rejects a rewritten body that loses the known deadline: %s", async (body) => {
    const altered = { ...revised, body };
    const quality = new GeminiDraftQuality("test-key", "test-model", async () => modelResponse(altered));

    await expect(quality.refine({ ...incomplete, feedback })).rejects.toThrow("Revised draft omitted the original due date.");
  });

  it("re-evaluates a draft that preserves the deadline in Korean notation", async () => {
    const localized = { ...revised, body: revised.body.replace("2026-12-09", "2026년 12월 9일") };
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(modelResponse({ score: 3, feedback }))
      .mockResolvedValueOnce(modelResponse(localized))
      .mockResolvedValueOnce(modelResponse({ score: 5, feedback: "원래 기한과 요청이 명확합니다." }));
    const quality = new GeminiDraftQuality("test-key", "test-model", transport);
    const app = buildVoiceMailApp({
      fixtureDirectory: join(import.meta.dirname, "../../evaluation/fixtures"),
      analyzer: {
        async analyze() {
          return {
            transcript: "서지아 님에게 12월 9일까지 회의 안건 초안 검토 의견을 부탁해 주세요.",
            recipientName: incomplete.recipientName,
            spokenEmail: null,
            request: incomplete.request,
            dueDate: incomplete.dueDate,
            ...incomplete.draft,
          };
        },
      },
      critic: quality,
      refiner: quality,
    });

    try {
      const processed = await app.inject({
        method: "POST",
        url: "/v1/voice-mail/process",
        payload: { thread_id: "quality-loop", file_path: "known-recipient.wav" },
      });
      expect(processed.statusCode).toBe(200);
      expect(processed.json()).toMatchObject({
        status: "simulated_sent", score: 5, revisionCount: 1, dueDate: incomplete.dueDate, ...localized,
      });
      expect(userFields(transport.mock.calls[1]?.[1])).toMatchObject({ feedback });
      expect(userFields(transport.mock.calls[2]?.[1])).toMatchObject({ draft: localized });

      const history = await app.inject("/v1/voice-mail/quality-loop/history");
      expect(history.json().result).toEqual(processed.json());
      expect(history.json().steps.map((step: { name: string }) => step.name)).toEqual([
        "process_audio", "sync_contacts", "critique_draft", "refine_draft", "critique_draft", "send_email",
      ]);
    } finally {
      await app.close();
    }
  });
});
