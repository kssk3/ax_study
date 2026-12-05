import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { AudioAnalyzer, AudioReanalysisContext, AudioSource } from "../../../application/ports.js";
import type { ClarificationField, MemoExtraction } from "../../../domain/VoiceMailRun.js";
import {
  groundRejectedClaims, hasUsableDraft, memoExtractionSchema, memoInstructions, sourceMentions, sourceSupportsDate, sourceSupportsRequest,
} from "./GeminiMemoExtraction.js";
import { GeminiStructuredOutput } from "./GeminiStructuredOutput.js";

const retryExtractionSchema = memoExtractionSchema.extend({
  evidence: z.object({
    recipient: z.string().nullable(),
    request: z.string().nullable(),
    dueDate: z.string().nullable(),
  }),
});

const initialInstruction = `Transcribe this Korean audio memo. ${memoInstructions}`;
const retryInstruction = [
  "Re-listen to the original Korean audio and concentrate on the fieldsToVerify in the source data.",
  "The priorTranscript is a fallible reference. Do not adopt its guesses. Listen again before confirming any field.",
  "For each confirmed field in fieldsToVerify return an exact, nonempty quote from your new transcript as evidence.",
  "Recipient evidence must include the name and any reported email. For unconfirmed fields return null evidence and mark uncertainFields.",
  "Quote the complete stated action and the exact absolute deadline. Keep requested actions close to the quoted wording.",
  memoInstructions,
].join(" ");
const invalidResponse = "Gemini returned an invalid email extraction.";

export class GeminiAudioAnalyzer implements AudioAnalyzer {
  private readonly client: GeminiStructuredOutput;

  constructor(apiKey: string, model: string, transport: typeof fetch = fetch) {
    this.client = new GeminiStructuredOutput(apiKey, model, transport);
  }

  async analyze(audio: AudioSource, context?: AudioReanalysisContext): Promise<MemoExtraction> {
    const bytes = await readFile(new URL(audio.uri));
    const inlineAudio = { inlineData: { mimeType: audio.mimeType, data: bytes.toString("base64") } };
    if (!context) {
      const proposed = await this.client.generate({
        parts: [inlineAudio], schema: memoExtractionSchema, instruction: initialInstruction,
        operation: "audio analysis", invalidResponse,
      });
      const extraction = groundRejectedClaims(proposed, [proposed.transcript]);
      if (!hasUsableDraft(extraction)) throw new Error(invalidResponse);
      return extraction;
    }

    const { evidence, ...proposed } = await this.client.generate({
      parts: [
        { text: JSON.stringify({ priorTranscript: context.transcript, fieldsToVerify: context.missing }) },
        inlineAudio,
      ],
      schema: retryExtractionSchema, instruction: retryInstruction,
      operation: "audio reanalysis", invalidResponse,
    });
    const extraction = groundRejectedClaims(proposed, [proposed.transcript, context.transcript]);
    const uncertain = new Set<ClarificationField>(extraction.uncertainFields);
    for (const field of context.missing) {
      const quote = evidence[field]?.trim();
      if (!quote || quote.includes("[불명확]") || !extraction.transcript.includes(quote)) {
        uncertain.add(field);
        continue;
      }
      if (field === "recipient" && (
        !extraction.recipientName || !sourceMentions(quote, extraction.recipientName) ||
        (extraction.spokenEmail && !sourceMentions(quote, extraction.spokenEmail))
      )) uncertain.add(field);
      if (field === "request" && !sourceSupportsRequest(quote, extraction.request, extraction.transcript)) uncertain.add(field);
      if (field === "dueDate" && !sourceSupportsDate(quote, extraction.dueDate, extraction.transcript)) uncertain.add(field);
    }
    if (uncertain.has("recipient")) {
      extraction.recipientName = null;
      extraction.spokenEmail = null;
    }
    if (uncertain.has("request")) extraction.request = null;
    if (uncertain.has("dueDate")) extraction.dueDate = null;
    extraction.uncertainFields = [...uncertain];
    if (!hasUsableDraft(extraction)) throw new Error(invalidResponse);
    return extraction;
  }
}
