import type { VoiceMailRunSnapshot } from "../domain/VoiceMailRun.js";
import { isReplay, type ClarificationReply, type CompletedVoiceMail, type VoiceMailHistory, type VoiceMailInput } from "./ports.js";
import type { ProcessVoiceMail } from "./ProcessVoiceMail.js";

export class VoiceMailThreadConflict extends Error {}
export class VoiceMailThreadNotFound extends Error {}
export class VoiceMailThreadNotAwaitingInput extends Error {}

export class VoiceMailRequests {
  private readonly activeThreads = new Set<string>();

  constructor(
    private readonly processVoiceMail: ProcessVoiceMail,
    private readonly history: VoiceMailHistory,
  ) {}

  process(threadId: string, audio: VoiceMailInput, fingerprint: string): Promise<VoiceMailRunSnapshot> {
    return this.exclusively(threadId, async () => {
      const previous = await this.history.findCompleted(threadId);
      if (previous === null) return this.processVoiceMail.execute({ threadId, audio, fingerprint });
      if (previous.fingerprint !== fingerprint) {
        throw new VoiceMailThreadConflict("This thread already has a result for different input.");
      }
      return previous.result;
    });
  }

  clarify(threadId: string, answer: ClarificationReply): Promise<VoiceMailRunSnapshot> {
    return this.exclusively(threadId, async () => {
      const previous = await this.history.findCompleted(threadId);
      if (previous && isReplay(previous.clarifications, answer)) return previous.result;
      if (previous && previous.result.status !== "needs_input") {
        throw new VoiceMailThreadNotAwaitingInput("This thread is not waiting for a correction.");
      }
      return this.processVoiceMail.clarify(threadId, answer);
    });
  }

  getHistory(threadId: string): Promise<CompletedVoiceMail | null> {
    return this.history.findCompleted(threadId);
  }

  private async exclusively<T>(threadId: string, run: () => Promise<T>): Promise<T> {
    if (this.activeThreads.has(threadId)) {
      throw new VoiceMailThreadConflict("This thread is already processing input.");
    }

    this.activeThreads.add(threadId);
    try {
      return await run();
    } finally {
      this.activeThreads.delete(threadId);
    }
  }
}
