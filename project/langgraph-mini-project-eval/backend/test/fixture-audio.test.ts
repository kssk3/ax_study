import { describe, expect, it } from "vitest";
import { FixtureAudioAnalyzer } from "../src/adapters/outbound/fake/FixtureAudioAnalyzer.js";

describe("bundled deterministic noisy-audio fixture", () => {
  it("reports a partially heard request with the recipient still unconfirmed after focused reanalysis", async () => {
    const audio = {
      uri: new URL("../../evaluation/fixtures/noisy-recipient.wav", import.meta.url).href,
      mimeType: "audio/wav",
    };
    const analyzer = new FixtureAudioAnalyzer();
    const partial = await analyzer.analyze(audio);
    const retry = await analyzer.analyze(audio, { transcript: partial.transcript, missing: ["recipient"] });
    for (const extraction of [partial, retry]) {
      expect(extraction).toMatchObject({ recipientName: null, dueDate: "2026-12-09", uncertainFields: ["recipient"] });
      expect(extraction.transcript).toContain("[잡음]");
      expect(extraction.request).toContain("회의 안건");
    }
  });
});
