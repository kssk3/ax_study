import { ApiError, type ApiErrorKind, type VoiceMailApi } from "../../application/ports.js";
import type { VoiceMailHistory, VoiceMailResult } from "../../domain/VoiceMail.js";

/**
 * Driven adapter for the backend HTTP contract.
 * Error body is not fixed by the contract yet; this reads
 * `{ error: { code, message } }`, `{ message }`, or `{ detail }` and falls back
 * to the HTTP status. Status map: 400/415/422 input, 413 too large, 404, 409,
 * 429 rate limited, 503 unavailable, anything else server.
 */
export class HttpVoiceMailApi implements VoiceMailApi {
  constructor(
    private readonly baseUrl = "",
    private readonly fetchFn: typeof fetch = (...args) => fetch(...args),
  ) {}

  async config(): Promise<{ audioMode: unknown }> {
    const body = await this.request<unknown>("/v1/voice-mail/config", { method: "GET" });
    const audioMode = body && typeof body === "object" ? (body as Record<string, unknown>).audioMode : undefined;
    return { audioMode };
  }

  async process(threadId: string, audio: Blob, fileName: string): Promise<VoiceMailResult> {
    const form = new FormData();
    form.append("thread_id", threadId);
    form.append("audio", audio, fileName);
    return this.request<VoiceMailResult>("/v1/voice-mail/process", { method: "POST", body: form });
  }

  async processText(threadId: string, text: string): Promise<VoiceMailResult> {
    return this.request<VoiceMailResult>("/v1/voice-mail/process", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ thread_id: threadId, text }),
    });
  }

  async clarify(threadId: string, text: string, questionId?: string): Promise<VoiceMailResult> {
    return this.request<VoiceMailResult>(`/v1/voice-mail/${encodeURIComponent(threadId)}/clarify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, questionId }),
    });
  }

  async history(threadId: string): Promise<VoiceMailHistory> {
    return this.request<VoiceMailHistory>(`/v1/voice-mail/${encodeURIComponent(threadId)}/history`, {
      method: "GET",
    });
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}${path}`, init);
    } catch (cause) {
      throw new ApiError("network", `서버에 연결할 수 없습니다: ${String(cause)}`);
    }
    const text = await response.text();
    const body = parseJson(text);
    if (!response.ok) {
      const { code, message } = readError(body, text, response.status);
      throw new ApiError(kindFor(response.status), message, response.status, code);
    }
    if (body === undefined) {
      throw new ApiError("server", "서버 응답이 JSON이 아닙니다.", response.status);
    }
    return body as T;
  }
}

function parseJson(text: string): unknown {
  if (text === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function readError(body: unknown, text: string, status: number): { code: string | null; message: string } {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const nested = b.error && typeof b.error === "object" ? (b.error as Record<string, unknown>) : null;
    const message = nested?.message ?? b.message ?? b.detail;
    const code = nested?.code ?? b.code ?? null;
    if (typeof message === "string") return { code: typeof code === "string" ? code : null, message };
  }
  return { code: null, message: text.trim() || `HTTP ${status}` };
}

function kindFor(status: number): ApiErrorKind {
  if (status === 400 || status === 415 || status === 422) return "invalid_input";
  if (status === 413) return "too_large";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 429) return "rate_limited";
  if (status === 503) return "unavailable";
  return "server";
}
