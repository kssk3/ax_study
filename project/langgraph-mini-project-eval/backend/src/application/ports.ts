import type { Contact } from "../domain/Contact.js";
import type { ClarificationField, Draft, MemoExtraction, SentVoiceMailRunSnapshot, VoiceMailRunSnapshot } from "../domain/VoiceMailRun.js";

/** Where the recorded memo lives. Kept as a reference so checkpoints stay small. */
export interface AudioSource {
  uri: string;
  mimeType: string;
}

export type VoiceMailInput = AudioSource | { kind: "text"; text: string };

export interface AudioReanalysisContext {
  transcript: string;
  missing: readonly ClarificationField[];
}

export interface ClarificationReply {
  text: string;
  questionId?: string;
}

export interface AcceptedClarification extends ClarificationReply {
  questionId: string;
}

export function isReplay(replies: readonly AcceptedClarification[] | undefined, answer: ClarificationReply): boolean {
  return replies?.some((reply) => reply.text === answer.text &&
    (answer.questionId === undefined || answer.questionId === reply.questionId)) ?? false;
}

// ---- Outbound ports (driven side) ----

export interface AudioAnalyzer {
  analyze(audio: AudioSource, context?: AudioReanalysisContext): Promise<MemoExtraction>;
}

export interface TextAnalyzer {
  analyze(text: string): Promise<MemoExtraction>;
  // Earlier answers are available for local validation only.
  clarify(
    previous: MemoExtraction, text: string, missing: readonly ClarificationField[], priorAnswers?: readonly string[],
  ): Promise<MemoExtraction>;
}

export interface ContactRepository {
  findByName(name: string): Promise<Contact[]>;
  /** Atomic insert-or-keep by normalized name. Returns the stored contact. */
  upsert(contact: Contact): Promise<Contact>;
}

export interface DraftReviewInput {
  draft: Draft;
  request: string | null;
  dueDate: string | null;
  recipientName: string | null;
}

export interface DraftReview {
  score: number;
  feedback: string;
}

export interface DraftCritic {
  review(input: DraftReviewInput): Promise<DraftReview>;
}

export interface DraftRefiner {
  refine(input: DraftReviewInput & { feedback: string }): Promise<Draft>;
}

export interface OutgoingEmail {
  threadId: string;
  to: string;
  subject: string;
  body: string;
}

export interface MailSender {
  /** Idempotent per threadId: returns the first recorded dispatch outcome. */
  send(outcome: DispatchOutcome): Promise<DispatchOutcome>;
}

// ---- Port implemented by the workflow engine adapter ----

export interface VoiceMailWorkflow {
  run(threadId: string, input: VoiceMailInput, fingerprint?: string): Promise<VoiceMailRunSnapshot>;
  clarify(threadId: string, answer: ClarificationReply): Promise<VoiceMailRunSnapshot>;
}

export interface CompletedVoiceMail {
  result: VoiceMailRunSnapshot;
  steps: readonly string[];
  fingerprint: string | null;
  clarifications?: readonly AcceptedClarification[];
}

export interface DispatchOutcome extends CompletedVoiceMail {
  result: SentVoiceMailRunSnapshot;
}

export interface VoiceMailHistory {
  findCompleted(threadId: string): Promise<CompletedVoiceMail | null>;
}
