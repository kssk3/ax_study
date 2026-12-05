import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { InvalidAudioInput } from "../../../application/InvalidAudioInput.js";
import type { AudioAnalyzer, AudioReanalysisContext, AudioSource } from "../../../application/ports.js";
import type { MemoExtraction } from "../../../domain/VoiceMailRun.js";

const demoSamples = new Map<string, { recipientName: string | null; noisy?: true }>([
  ["637dfb38a65cf06b55543fd4c07fb9ab7831b4d879a48aad2590e44771b4906b", { recipientName: "서지아" }],
  ["87c05bfd1278cac8066b9e6913da7cf959a796050d775525f623d02f91629c06", { recipientName: null }],
  ["5504f05e699797dd96542b831e786078e5a51b6a215fe6032bfd72a0331d7caf", { recipientName: null, noisy: true }],
]);

export class FixtureAudioAnalyzer implements AudioAnalyzer {
  // The noisy example remains unclear on reanalysis so the local demo exercises the reply flow.
  async analyze(audio: AudioSource, _context?: AudioReanalysisContext): Promise<MemoExtraction> {
    const bytes = await readFile(new URL(audio.uri));
    const sample = demoSamples.get(createHash("sha256").update(bytes).digest("hex"));
    if (!sample) {
      throw new InvalidAudioInput("Demo mode only accepts the bundled known-recipient.wav, missing-recipient.wav and noisy-recipient.wav samples.");
    }
    const { recipientName, noisy } = sample;
    const request = "회의 안건 초안을 검토하고 의견을 회신해 주세요.";
    const dueDate = "2026-12-09";
    const body = `안녕하세요. ${dueDate}까지 ${request} 감사합니다.`;
    const opening = noisy ? "[잡음] 님에게 이메일을 써 주세요. " : recipientName ? `${recipientName} 님에게 이메일을 써 주세요. ` : "";
    return {
      transcript: opening + body,
      recipientName,
      spokenEmail: null,
      request,
      dueDate,
      subject: "회의 안건 초안 검토 요청",
      body,
      uncertainFields: noisy ? ["recipient"] : [],
    };
  }
}
