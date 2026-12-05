import { z } from "zod";
import { VoiceMailModelError } from "../../../application/VoiceMailModelError.js";

type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

const responseSchema = z.object({
  candidates: z.array(z.object({
    content: z.object({
      parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })),
    }),
  })),
});

export class GeminiStructuredOutput {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly transport: typeof fetch,
  ) {}

  async generate<T>(options: {
    parts: readonly GeminiPart[];
    schema: z.ZodType<T>;
    operation: string;
    invalidResponse: string;
    instruction?: string;
  }): Promise<T> {
    const { $schema: _schemaVersion, ...responseJsonSchema } = z.toJSONSchema(options.schema);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const response = await this.transport(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({
        systemInstruction: options.instruction ? { parts: [{ text: options.instruction }] } : undefined,
        contents: [{ parts: options.parts }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema },
      }),
    });

    if (!response.ok) {
      const message = `Gemini ${options.operation} failed with HTTP ${response.status}.`;
      if (response.status === 429) throw new VoiceMailModelError("rate_limited", message);
      if (response.status === 503) throw new VoiceMailModelError("unavailable", message);
      throw new Error(message);
    }
    const parsed = responseSchema.safeParse(await response.json().catch(() => null));
    const text = parsed.success
      ? parsed.data.candidates[0]?.content.parts.filter((part) => !part.thought).map((part) => part.text ?? "").join("")
      : undefined;
    if (!text) throw new Error(options.invalidResponse);

    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      throw new Error(options.invalidResponse);
    }
    const output = options.schema.safeParse(value);
    if (!output.success) throw new Error(options.invalidResponse);
    return output.data;
  }
}
