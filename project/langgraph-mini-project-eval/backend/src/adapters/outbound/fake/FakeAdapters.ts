import type {
  AudioAnalyzer,
  AudioSource,
  ContactRepository,
  DispatchOutcome,
  DraftCritic,
  DraftRefiner,
  DraftReview,
  DraftReviewInput,
  MailSender,
  OutgoingEmail,
} from "../../../application/ports.js";
import { Contact } from "../../../domain/Contact.js";
import type { Draft, MemoExtraction } from "../../../domain/VoiceMailRun.js";

/** Returns a fixed extraction — stands in for the Gemini audio adapter. */
export class FixedAudioAnalyzer implements AudioAnalyzer {
  readonly calls: AudioSource[] = [];
  constructor(private readonly extraction: MemoExtraction) {}

  async analyze(audio: AudioSource): Promise<MemoExtraction> {
    this.calls.push(audio);
    return { ...this.extraction };
  }
}

export class InMemoryContactRepository implements ContactRepository {
  private readonly rows: Contact[] = [];

  constructor(seed: readonly Contact[] = []) {
    this.rows.push(...seed);
  }

  async findByName(name: string): Promise<Contact[]> {
    return this.rows.filter((c) => c.matchesName(name));
  }

  async upsert(contact: Contact): Promise<Contact> {
    const existing = this.rows.find((c) => c.key === contact.key);
    if (existing) return existing;
    this.rows.push(contact);
    return contact;
  }

  all(): readonly Contact[] {
    return [...this.rows];
  }
}

/** Returns scores from a fixed sequence; the last one repeats. */
export class ScriptedCritic implements DraftCritic {
  private index = 0;
  constructor(private readonly scores: readonly number[]) {
    if (scores.length === 0) throw new Error("ScriptedCritic needs at least one score");
  }

  async review(_input: DraftReviewInput): Promise<DraftReview> {
    const score = this.scores[Math.min(this.index, this.scores.length - 1)]!;
    this.index += 1;
    return { score, feedback: score >= 4 ? "Meets the business-email rules." : "State the deadline and soften the tone." };
  }
}

export class AppendingRefiner implements DraftRefiner {
  async refine(input: DraftReviewInput & { feedback: string }): Promise<Draft> {
    const due = input.dueDate ? `\n\n회신 기한: ${input.dueDate}` : "";
    return { subject: input.draft.subject, body: `${input.draft.body}${due}` };
  }
}

/** Simulated sender: logs and records one dispatch per thread. */
export class InMemoryMailSender implements MailSender {
  private readonly byThread = new Map<string, DispatchOutcome>();

  constructor(private readonly log: (line: string) => void = () => {}) {}

  async send(outcome: DispatchOutcome): Promise<DispatchOutcome> {
    const { threadId, recipientEmail, subject } = outcome.result;
    const existing = this.byThread.get(threadId);
    if (existing) return existing;
    this.byThread.set(threadId, outcome);
    this.log(`[simulated send] to=${recipientEmail} subject="${subject}"`);
    return outcome;
  }

  get sent(): OutgoingEmail[] {
    return Array.from(this.byThread.values(), ({ result: { threadId, recipientEmail, subject, body } }) => ({
      threadId, to: recipientEmail, subject, body,
    }));
  }
}
