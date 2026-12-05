import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { GeminiAudioAnalyzer } from "../src/adapters/outbound/gemini/GeminiAudioAnalyzer.js";
import { buildVoiceMailApp } from "../src/bootstrap/httpApp.js";

const fixture = new URL("../../evaluation/fixtures/known-recipient.wav", import.meta.url);
const extraction = {
  transcript: "서지아 님에게 2026년 12월 9일까지 회신을 부탁해 주세요.",
  recipientName: "서지아",
  spokenEmail: null,
  request: "회신",
  dueDate: "2026-12-09",
  subject: "회신 요청",
  body: "2026년 12월 9일까지 회신 부탁드립니다.",
  uncertainFields: [],
};

describe("Gemini audio transport", () => {
  it("sends WAV bytes directly and decodes the structured extraction", async () => {
    const transport = vi.fn<typeof fetch>(async () => Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] } }],
    }));
    const analyzer = new GeminiAudioAnalyzer("test-key", "test-model", transport);

    await expect(analyzer.analyze({ uri: fixture.href, mimeType: "audio/wav" })).resolves.toEqual(extraction);
    const [url, init] = transport.mock.calls[0]!;
    expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("test-key");
    const request = JSON.parse(String(init?.body));
    const inline = request.contents[0].parts.find((part: { inlineData?: unknown }) => part.inlineData).inlineData;
    expect(inline.mimeType).toBe("audio/wav");
    expect(Buffer.from(inline.data, "base64")).toEqual(await readFile(fixture));
    expect(request.generationConfig.responseMimeType).toBe("application/json");
  });

  it("rejects an incomplete model response before it reaches the workflow", async () => {
    const transport = vi.fn<typeof fetch>(async () => Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ subject: "partial" }) }] } }],
    }));
    const analyzer = new GeminiAudioAnalyzer("test-key", "test-model", transport);

    await expect(analyzer.analyze({ uri: fixture.href, mimeType: "audio/wav" }))
      .rejects.toThrow("Gemini returned an invalid email extraction.");
  });

  it.each([
    { status: 429, code: "model_rate_limited" },
    { status: 503, code: "model_unavailable" },
  ])("reports a model HTTP $status and leaves retry to the caller", async ({ status, code }) => {
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ detail: "private provider detail" }, { status }))
      .mockImplementation(async () => Response.json({
        candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] } }],
      }));
    const app = buildVoiceMailApp({
      fixtureDirectory: join(import.meta.dirname, "../../evaluation/fixtures"),
      analyzer: new GeminiAudioAnalyzer("test-key", "test-model", transport),
    });
    const post = {
      method: "POST" as const,
      url: "/v1/voice-mail/process",
      payload: { thread_id: `model-${status}`, file_path: "known-recipient.wav" },
    };
    const history = `/v1/voice-mail/model-${status}/history`;
    try {
      const failed = await app.inject(post);
      expect(failed.statusCode).toBe(status);
      expect(failed.json()).toEqual({ error: { code, message: expect.any(String) } });
      expect(failed.body).not.toContain("private provider detail");
      expect(transport).toHaveBeenCalledTimes(1);
      expect((await app.inject(history)).statusCode).toBe(404);

      const retried = await app.inject(post);
      expect(retried.statusCode).toBe(200);
      expect(retried.json().status).toBe("simulated_sent");
      expect((await app.inject(history)).json().result).toEqual(retried.json());
      const replay = await app.inject(post);
      expect(replay.statusCode).toBe(200);
      expect(replay.json()).toEqual(retried.json());
      expect(transport).toHaveBeenCalledTimes(2);
    } finally {
      await app.close();
    }
  });
});
