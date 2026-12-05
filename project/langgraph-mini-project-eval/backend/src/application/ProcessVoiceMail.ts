import type { VoiceMailRunSnapshot } from "../domain/VoiceMailRun.js";
import type { ClarificationReply, VoiceMailInput, VoiceMailWorkflow } from "./ports.js";

export interface ProcessVoiceMailCommand {
  threadId: string;
  audio: VoiceMailInput;
  fingerprint?: string;
}

/** Inbound use case: run the whole pipeline once for a thread. */
export class ProcessVoiceMail {
  constructor(private readonly workflow: VoiceMailWorkflow) {}

  execute(command: ProcessVoiceMailCommand): Promise<VoiceMailRunSnapshot> {
    if (command.threadId.trim() === "") {
      throw new Error("threadId is required");
    }
    return this.workflow.run(command.threadId, command.audio, command.fingerprint);
  }

  clarify(threadId: string, answer: ClarificationReply): Promise<VoiceMailRunSnapshot> {
    return this.workflow.clarify(threadId, answer);
  }
}
