export class VoiceMailModelError extends Error {
  constructor(readonly reason: "rate_limited" | "unavailable", message: string) {
    super(message);
  }
}
