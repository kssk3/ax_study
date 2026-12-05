import type { VoiceMailHistory, VoiceMailResult } from "../domain/VoiceMail.js";

/** Outbound port: the backend HTTP contract as seen by the frontend. */
export interface VoiceMailApi {
  /** Raw `GET /v1/voice-mail/config` body; the service validates audioMode. */
  config(): Promise<{ audioMode: unknown }>;
  process(threadId: string, audio: Blob, fileName: string): Promise<VoiceMailResult>;
  /** Typed memo instead of a recording; runs the same pipeline without the audio step. */
  processText(threadId: string, text: string): Promise<VoiceMailResult>;
  /** Answer to a reprompt question for a thread in `needs_input`. */
  clarify(threadId: string, text: string, questionId?: string): Promise<VoiceMailResult>;
  history(threadId: string): Promise<VoiceMailHistory>;
}

/** Raw microphone capture: mono float samples at the device rate. */
export interface Recording {
  samples: Float32Array;
  sampleRate: number;
}

/** Outbound port: microphone access. The browser adapter uses getUserMedia. */
export interface AudioRecorder {
  /** Asks for microphone permission and starts capturing. */
  start(): Promise<void>;
  stop(): Promise<Recording>;
  /** Stops capturing and drops the samples. */
  cancel(): void;
}

export type ApiErrorKind =
  | "invalid_input"
  | "too_large"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "unavailable"
  | "server"
  | "network";

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status: number | null = null,
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
