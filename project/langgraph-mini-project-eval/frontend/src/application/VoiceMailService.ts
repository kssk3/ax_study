import {
  type AudioMode,
  isAudioMode,
  isValidThreadId,
  MEMO_MAX_LENGTH,
  normalizeMemo,
  type VoiceMailHistory,
  type VoiceMailResult,
} from "../domain/VoiceMail.js";
import { composeMemo, type MemoFields } from "../domain/MemoForm.js";
import {
  encodeWav,
  RECORDING_MAX_SECONDS,
  RECORDING_MIN_SECONDS,
  RECORDING_SAMPLE_RATE,
  resample,
} from "../domain/Wav.js";
import { ApiError, type Recording, type VoiceMailApi } from "./ports.js";

const ACCEPTED_AUDIO = ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"];

/** Use cases for the browser: validate locally, then call the backend port. */
export class VoiceMailService {
  constructor(private readonly api: VoiceMailApi) {}

  async submit(threadId: string, file: File | null): Promise<VoiceMailResult> {
    const id = threadId.trim();
    if (!isValidThreadId(id)) {
      throw new ApiError("invalid_input", "thread_id는 영문·숫자로 시작하고 영문·숫자·._- 로 된 1~128자여야 합니다.");
    }
    if (file === null || file.size === 0) {
      throw new ApiError("invalid_input", "WAV 음성 파일을 선택하세요.");
    }
    const isWav = ACCEPTED_AUDIO.includes(file.type) || file.name.toLowerCase().endsWith(".wav");
    if (!isWav) {
      throw new ApiError("invalid_input", "WAV 파일만 올릴 수 있습니다.");
    }
    return this.api.process(id, file, file.name);
  }

  /** Turns a microphone capture into a 16 kHz mono WAV and sends it like an uploaded file. */
  async submitRecording(threadId: string, recording: Recording | null, now: Date = new Date()): Promise<VoiceMailResult> {
    const id = this.requireThreadId(threadId);
    if (recording === null || recording.samples.length === 0) {
      throw new ApiError("invalid_input", "먼저 녹음 버튼을 눌러 말한 뒤 중지하세요.");
    }
    const seconds = recording.samples.length / recording.sampleRate;
    if (seconds < RECORDING_MIN_SECONDS) {
      throw new ApiError("invalid_input", "녹음이 너무 짧습니다. 받는 사람과 요청 내용을 말해 주세요.");
    }
    const maxSamples = Math.floor(RECORDING_MAX_SECONDS * recording.sampleRate);
    const samples = recording.samples.length > maxSamples ? recording.samples.subarray(0, maxSamples) : recording.samples;
    const wav = encodeWav(resample(samples, recording.sampleRate, RECORDING_SAMPLE_RATE), RECORDING_SAMPLE_RATE);
    const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\..*$/, "");
    const name = `recording-${stamp}.wav`;
    return this.api.process(id, new Blob([wav as BlobPart], { type: "audio/wav" }), name);
  }

  /** Item-by-item entry: validates required fields, then sends one composed memo. */
  async submitFields(threadId: string, fields: MemoFields): Promise<VoiceMailResult> {
    const id = this.requireThreadId(threadId);
    const composed = composeMemo(fields);
    if (!composed.ok) {
      throw new FieldErrors(composed.errors);
    }
    return this.api.processText(id, composed.text);
  }

  async submitText(threadId: string, memo: string): Promise<VoiceMailResult> {
    const id = this.requireThreadId(threadId);
    const text = normalizeMemo(memo);
    if (text === null) {
      throw new ApiError(
        "invalid_input",
        memo.trim() === "" ? "메모 내용을 입력하세요." : `메모는 ${MEMO_MAX_LENGTH}자 이하로 입력하세요.`,
      );
    }
    return this.api.processText(id, text);
  }

  async clarify(threadId: string, answer: string, questionId?: string): Promise<VoiceMailResult> {
    const id = this.requireThreadId(threadId);
    const text = normalizeMemo(answer);
    if (text === null) {
      throw new ApiError(
        "invalid_input",
        answer.trim() === "" ? "보충할 내용을 입력하세요." : `보충 내용은 ${MEMO_MAX_LENGTH}자 이하로 입력하세요.`,
      );
    }
    return this.api.clarify(id, text, questionId);
  }

  private requireThreadId(threadId: string): string {
    const id = threadId.trim();
    if (!isValidThreadId(id)) {
      throw new ApiError("invalid_input", "thread_id는 영문·숫자로 시작하고 영문·숫자·._- 로 된 1~128자여야 합니다.");
    }
    return id;
  }

  /** Which audio analysis the backend uses; throws when it cannot be confirmed. */
  async loadAudioMode(): Promise<AudioMode> {
    const { audioMode } = await this.api.config();
    if (!isAudioMode(audioMode)) {
      throw new ApiError("server", `알 수 없는 audioMode 값입니다: ${String(audioMode)}`);
    }
    return audioMode;
  }

  async loadHistory(threadId: string): Promise<VoiceMailHistory> {
    const id = threadId.trim();
    if (!isValidThreadId(id)) {
      throw new ApiError("invalid_input", "조회할 thread_id를 확인하세요.");
    }
    return this.api.history(id);
  }
}

/** Validation failure of the item form; `fields` maps each field to its message. */
export class FieldErrors extends ApiError {
  constructor(readonly fields: Partial<Record<keyof MemoFields, string>>) {
    super("invalid_input", Object.values(fields).join(" "));
  }
}
