import { DomainError } from "./DomainError.js";
import { QualityPolicy, type ReviewDecision } from "./QualityPolicy.js";
import { QualityScore } from "./QualityScore.js";
import type { ContactChange, RecipientResolution, UnresolvedReason } from "./RecipientResolver.js";

export type RunStatus =
  | "extracted"
  | "recipient_resolved"
  | "reviewed"
  | "revised"
  | "sent"
  | "needs_input"
  | "needs_review";

export type ClarificationField = "recipient" | "request" | "dueDate";
export type InputKind = "audio" | "text";
export type ClarificationReason = "unclear_input" | "request_missing" | UnresolvedReason;
export interface Reprompt {
  questionId: string;
  question: string;
  missing: ClarificationField[];
  attempt: number;
  maxAttempts: number;
}

export type StopReason = UnresolvedReason | "quality_not_met" | ClarificationReason | "clarification_exhausted";

export type NextAction = "resolve_recipient" | "review" | "refine" | "send" | "end";

export interface MemoExtraction {
  transcript: string;
  recipientName: string | null;
  spokenEmail: string | null;
  request: string | null;
  dueDate: string | null;
  subject: string;
  body: string;
  uncertainFields?: ClarificationField[];
  meetingIntent?: true;
  scheduleQuestion?: string;
}

export interface Draft {
  subject: string;
  body: string;
}

/** Plain, serializable form of the aggregate — what LangGraph checkpoints. */
export interface VoiceMailRunSnapshot {
  threadId: string;
  inputKind?: InputKind;
  reprompt?: Reprompt | null;
  status: RunStatus;
  transcript: string;
  recipientName: string | null;
  spokenEmail: string | null;
  recipientEmail: string | null;
  request: string | null;
  dueDate: string | null;
  subject: string;
  body: string;
  score: number | null;
  feedback: string | null;
  revisionCount: number;
  lastDecision: ReviewDecision | null;
  stopReason: StopReason | null;
  stopDetail: string | null;
  contactChange: ContactChange | null;
  dispatchId: string | null;
}

export type SentVoiceMailRunSnapshot = VoiceMailRunSnapshot & {
  status: "sent";
  recipientEmail: string;
  dispatchId: string;
};

/**
 * Aggregate root for one voice-memo → email run.
 * Owns lifecycle transitions and the revision counter; every mutation goes
 * through a method that checks the current status first.
 */
export class VoiceMailRun {
  private constructor(
    private state: VoiceMailRunSnapshot,
    private readonly policy: QualityPolicy,
  ) {}

  static start(threadId: string, extraction: MemoExtraction, policy = new QualityPolicy()): VoiceMailRun {
    if (threadId.trim() === "") throw new DomainError("threadId is required");
    return new VoiceMailRun(
      {
        threadId,
        status: "extracted",
        transcript: extraction.transcript,
        recipientName: extraction.recipientName,
        spokenEmail: extraction.spokenEmail,
        recipientEmail: null,
        request: extraction.request,
        dueDate: extraction.dueDate,
        subject: extraction.subject,
        body: extraction.body,
        score: null,
        feedback: null,
        revisionCount: 0,
        lastDecision: null,
        stopReason: null,
        stopDetail: null,
        contactChange: null,
        dispatchId: null,
      },
      policy,
    );
  }

  static restore(snapshot: VoiceMailRunSnapshot, policy = new QualityPolicy()): VoiceMailRun {
    return new VoiceMailRun({ ...snapshot }, policy);
  }

  toSnapshot(): VoiceMailRunSnapshot {
    return { ...this.state };
  }

  get status(): RunStatus {
    return this.state.status;
  }

  get revisionCount(): number {
    return this.state.revisionCount;
  }

  get draft(): Draft {
    return { subject: this.state.subject, body: this.state.body };
  }

  get recipientName(): string | null {
    return this.state.recipientName;
  }

  get spokenEmail(): string | null {
    return this.state.spokenEmail;
  }

  bindRecipient(resolution: RecipientResolution): void {
    this.require("extracted");
    if (!resolution.resolved) {
      this.stop(resolution.reason, resolution.detail);
      return;
    }
    this.state.recipientEmail = resolution.contact.email.value;
    this.state.contactChange = resolution.change;
    this.state.status = "recipient_resolved";
  }

  askForClarification(reason: ClarificationReason, reprompt: Reprompt): void {
    this.require("extracted");
    this.state.status = "needs_input";
    this.state.stopReason = reason;
    this.state.reprompt = reprompt;
  }

  stopAfterClarification(): void {
    this.require("extracted");
    this.state.reprompt = null;
    this.stop("clarification_exhausted", "Required memo fields are still unclear.");
  }

  recordReview(score: QualityScore, feedback: string): ReviewDecision {
    this.require("recipient_resolved", "revised");
    const decision = this.policy.decide(score, this.state.revisionCount);
    this.state.score = score.value;
    this.state.feedback = feedback;
    this.state.lastDecision = decision;
    this.state.status = "reviewed";
    if (decision === "needs_review") {
      this.stop(
        "quality_not_met",
        `Score ${score.value} after ${this.state.revisionCount} revisions is below ${QualityScore.PASSING}.`,
      );
    }
    return decision;
  }

  applyRevision(draft: Draft): void {
    this.require("reviewed");
    if (this.state.lastDecision !== "refine") {
      throw new DomainError("The last review did not ask for a revision");
    }
    this.state.subject = draft.subject;
    this.state.body = draft.body;
    this.state.revisionCount += 1;
    this.state.status = "revised";
  }

  markSent(dispatchId: string): SentVoiceMailRunSnapshot {
    this.require("reviewed");
    if (this.state.lastDecision !== "send" || this.state.recipientEmail === null) {
      throw new DomainError("Only a reviewed run with a recipient and a send decision can be sent");
    }
    this.state.dispatchId = dispatchId;
    this.state.status = "sent";
    return { ...this.state, status: "sent", dispatchId, recipientEmail: this.state.recipientEmail };
  }

  nextAction(): NextAction {
    switch (this.state.status) {
      case "extracted":
        return "resolve_recipient";
      case "recipient_resolved":
      case "revised":
        return "review";
      case "reviewed":
        return this.state.lastDecision === "refine" ? "refine" : "send";
      case "sent":
      case "needs_input":
      case "needs_review":
        return "end";
    }
  }

  private stop(reason: StopReason, detail: string): void {
    this.state.stopReason = reason;
    this.state.stopDetail = detail;
    this.state.status = "needs_review";
  }

  private require(...allowed: RunStatus[]): void {
    if (!allowed.includes(this.state.status)) {
      throw new DomainError(
        `Run ${this.state.threadId} is "${this.state.status}", expected ${allowed.join(" or ")}`,
      );
    }
  }
}
