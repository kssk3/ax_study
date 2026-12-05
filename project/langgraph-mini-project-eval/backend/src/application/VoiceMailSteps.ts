import { QualityPolicy } from "../domain/QualityPolicy.js";
import { QualityScore } from "../domain/QualityScore.js";
import { RecipientResolver } from "../domain/RecipientResolver.js";
import { EmailAddress } from "../domain/EmailAddress.js";
import { VoiceMailRun, type ClarificationField, type InputKind, type MemoExtraction, type NextAction, type VoiceMailRunSnapshot } from "../domain/VoiceMailRun.js";
import { VoiceMailThreadConflict } from "./VoiceMailRequests.js";
import type {
  AcceptedClarification,
  AudioAnalyzer,
  AudioReanalysisContext,
  AudioSource,
  ContactRepository,
  DispatchOutcome,
  DraftCritic,
  DraftRefiner,
  DraftReviewInput,
  MailSender,
  TextAnalyzer,
} from "./ports.js";

/**
 * Application service with one method per workflow node.
 * Each step restores the aggregate from a snapshot, calls one port, lets the
 * domain decide, and returns the new snapshot. The workflow engine only
 * sequences these calls; it holds no business rules.
 */
export class VoiceMailSteps {
  private readonly resolver = new RecipientResolver();

  constructor(
    private readonly analyzer: AudioAnalyzer,
    private readonly contacts: ContactRepository,
    private readonly critic: DraftCritic,
    private readonly refiner: DraftRefiner,
    private readonly sender: MailSender,
    private readonly policy: QualityPolicy = new QualityPolicy(),
    private readonly textAnalyzer?: TextAnalyzer,
  ) {}

  analyzeAudio(audio: AudioSource, context?: AudioReanalysisContext): Promise<MemoExtraction> {
    return context ? this.analyzer.analyze(audio, context) : this.analyzer.analyze(audio);
  }

  async analyzeText(text: string): Promise<MemoExtraction> {
    if (!this.textAnalyzer) throw new Error("Text analyzer is not configured.");
    return { ...await this.textAnalyzer.analyze(text), transcript: text };
  }

  async clarify(
    previous: MemoExtraction, text: string, missing: readonly ClarificationField[], priorAnswers?: readonly string[],
  ): Promise<MemoExtraction> {
    if (!this.textAnalyzer) throw new Error("Text analyzer is not configured.");
    return this.textAnalyzer.clarify(previous, text, missing, priorAnswers);
  }

  start(threadId: string, extraction: MemoExtraction, inputKind: InputKind): VoiceMailRunSnapshot {
    return { ...VoiceMailRun.start(threadId, extraction, this.policy).toSnapshot(), inputKind, reprompt: null };
  }

  async syncContacts(snapshot: VoiceMailRunSnapshot, meetingIntent = false): Promise<VoiceMailRunSnapshot> {
    const run = this.restore(snapshot);
    const suppliedEmail = run.spokenEmail?.trim();
    if (meetingIntent && suppliedEmail && !EmailAddress.isValidMeetingAddress(suppliedEmail)) {
      run.bindRecipient({
        resolved: false,
        reason: "recipient_email_invalid",
        detail: "The supplied meeting email address is not valid.",
      });
      return run.toSnapshot();
    }
    let candidates = run.recipientName ? await this.contacts.findByName(run.recipientName) : [];
    if (meetingIntent && candidates.length > 1 && suppliedEmail) {
      const email = EmailAddress.create(suppliedEmail);
      const matching = candidates.filter((contact) => contact.email.equals(email));
      if (matching.length === 1) candidates = matching;
    }
    let resolution = this.resolver.resolve(run.recipientName, run.spokenEmail, candidates);
    if (resolution.resolved && resolution.change.kind === "created") {
      const stored = await this.contacts.upsert(resolution.contact);
      if (!stored.email.equals(resolution.contact.email)) {
        resolution = this.resolver.resolve(run.recipientName, run.spokenEmail, [stored]);
      }
    }
    run.bindRecipient(resolution);
    return run.toSnapshot();
  }

  async critiqueDraft(snapshot: VoiceMailRunSnapshot): Promise<VoiceMailRunSnapshot> {
    const run = this.restore(snapshot);
    const review = await this.critic.review(reviewInput(snapshot));
    run.recordReview(QualityScore.of(review.score), review.feedback);
    return run.toSnapshot();
  }

  async refineDraft(snapshot: VoiceMailRunSnapshot): Promise<VoiceMailRunSnapshot> {
    const run = this.restore(snapshot);
    const draft = await this.refiner.refine({
      ...reviewInput(snapshot),
      feedback: snapshot.feedback ?? "",
    });
    run.applyRevision(draft);
    return run.toSnapshot();
  }

  async sendEmail(
    snapshot: VoiceMailRunSnapshot, steps: readonly string[], fingerprint: string | null,
    clarifications: readonly AcceptedClarification[] = [],
  ): Promise<DispatchOutcome> {
    const run = this.restore(snapshot);
    const completed = await this.sender.send({
      result: run.markSent(`sim-${snapshot.threadId}`),
      steps,
      fingerprint,
      clarifications,
    });
    if (completed.fingerprint !== fingerprint) {
      throw new VoiceMailThreadConflict("This thread already has a result for different input.");
    }
    return completed;
  }

  nextAction(snapshot: VoiceMailRunSnapshot): NextAction {
    return this.restore(snapshot).nextAction();
  }

  private restore(snapshot: VoiceMailRunSnapshot): VoiceMailRun {
    return VoiceMailRun.restore(snapshot, this.policy);
  }
}

function reviewInput(s: VoiceMailRunSnapshot): DraftReviewInput {
  return {
    draft: { subject: s.subject, body: s.body },
    request: s.request,
    dueDate: s.dueDate,
    recipientName: s.recipientName,
  };
}
