// Wire types copied from the HTTP contract in ../handoff.md.
// Kept framework-free so UI and tests share one definition.

/** needs_input: the run stopped before contacts/send and asks the user a question (reprompt). */
export type WireStatus = "simulated_sent" | "needs_review" | "needs_input";

export type InputKind = "audio" | "text";

/** Question shown when the memo was unclear (noise) or lacked a required field. */
export interface Reprompt {
  questionId?: string;
  question: string;
  missing: string[];
  attempt: number;
  maxAttempts: number;
}

export interface ContactChange {
  kind: "matched" | "created";
  name: string;
  email: string;
}

export interface VoiceMailResult {
  threadId: string;
  status: WireStatus;
  stopReason: string | null;
  recipientName: string | null;
  recipientEmail: string | null;
  subject: string | null;
  body: string | null;
  dueDate: string | null;
  score: number | null;
  feedback: string | null;
  revisionCount: number;
  contactChange: ContactChange | null;
  /** Optional so results from a backend without text/reprompt support still render. */
  inputKind?: InputKind;
  transcript?: string | null;
  reprompt?: Reprompt | null;
}

export interface HistoryStep {
  name: string;
  [extra: string]: unknown;
}

export interface VoiceMailHistory {
  threadId: string;
  result: VoiceMailResult;
  steps: HistoryStep[];
}

const PASSING_SCORE = 4;

const STOP_REASON_LABELS: Record<string, string> = {
  quality_not_met: "보완 2회 후에도 품질 기준(4점) 미달",
  recipient_missing: "수신자를 찾지 못함",
  request_missing: "용건을 찾지 못함",
  unclear_input: "잡음 등으로 내용을 알아듣지 못함",
  clarification_exhausted: "2회 보충한 뒤에도 내용이 불명확함",
  recipient_unknown: "주소록에 없는 수신자",
  recipient_ambiguous: "같은 이름의 연락처가 여러 개",
  recipient_conflict: "말한 주소가 저장된 주소와 다름",
  recipient_email_invalid: "말한 이메일 형식이 올바르지 않음",
};

/** Read-only view of one run's outcome, with display rules in one place. */
export class ResultView {
  constructor(readonly result: VoiceMailResult) {}

  get isSimulatedSend(): boolean {
    return this.result.status === "simulated_sent";
  }

  get isAwaitingInput(): boolean {
    return this.result.status === "needs_input";
  }

  get statusLabel(): string {
    if (this.isSimulatedSend) return "모의 발송 완료 (실제 메일 아님)";
    return this.isAwaitingInput ? "추가 정보 필요" : "검수 보류";
  }

  get inputLabel(): string | null {
    if (this.result.inputKind === "audio") return "음성";
    if (this.result.inputKind === "text") return "텍스트";
    return null;
  }

  /** e.g. "보충 1 / 2회" — the answer the user is about to give. */
  get attemptLabel(): string | null {
    const r = this.result.reprompt;
    return r ? `보충 ${r.attempt} / ${r.maxAttempts}회` : null;
  }

  get missingLabel(): string | null {
    const names: Record<string, string> = { recipient: "수신자", request: "용건", dueDate: "기한" };
    const missing = this.result.reprompt?.missing ?? [];
    return missing.length ? missing.map((m) => names[m] ?? m).join(", ") : null;
  }

  /**
   * Policy A (PROJECT.md Step 3, chosen by the requester): after 2 revisions the
   * run is sent even if the score stays below 4. Make that visible.
   */
  get limitNote(): string | null {
    const { score } = this.result;
    if (!this.isSimulatedSend || score === null || score >= PASSING_SCORE) return null;
    return `품질 기준(${PASSING_SCORE}점) 미달 · 보완 ${this.result.revisionCount}회 한도에 도달해 발송됨 (과제 Step 3 규칙)`;
  }

  get reasonLabel(): string | null {
    const reason = this.result.stopReason;
    if (reason === null) return null;
    return STOP_REASON_LABELS[reason] ?? reason;
  }

  get scoreLabel(): string {
    return this.result.score === null ? "채점 전" : `${this.result.score} / 5`;
  }

  get recipientLabel(): string {
    const { recipientName, recipientEmail } = this.result;
    if (recipientName && recipientEmail) return `${recipientName} <${recipientEmail}>`;
    // A name the model heard but the address book did not resolve is not a recipient yet.
    if (recipientName) return `${recipientName} (인식된 이름 · 주소 미확인)`;
    return recipientEmail ?? "없음";
  }

  get contactChangeLabel(): string | null {
    const c = this.result.contactChange;
    if (c === null) return null;
    return c.kind === "created" ? `새 연락처 등록: ${c.name} <${c.email}>` : `기존 연락처 사용: ${c.name}`;
  }
}

/** Same rule as the backend's parseThreadId: 1–128 chars, first a letter or digit. */
const THREAD_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
export const THREAD_ID_MAX_LENGTH = 128;

export function isValidThreadId(value: string): boolean {
  return THREAD_ID_PATTERN.test(value);
}

/** Backend `GET /v1/voice-mail/config` audioMode: demo = example analysis, gemini = real model. */
export type AudioMode = "demo" | "gemini";

export function isAudioMode(value: unknown): value is AudioMode {
  return value === "demo" || value === "gemini";
}

/** Same limit as the input-reprompt contract: trimmed 1–2000 characters. */
export const MEMO_MAX_LENGTH = 2000;

export function normalizeMemo(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= MEMO_MAX_LENGTH ? trimmed : null;
}
