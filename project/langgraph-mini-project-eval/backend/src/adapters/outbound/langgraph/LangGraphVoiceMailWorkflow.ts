import {
  Annotation,
  Command,
  END,
  START,
  StateGraph,
  interrupt,
  type BaseCheckpointSaver,
} from "@langchain/langgraph";
import {
  clarificationResult, maxClarificationAttempts, missingFields, reconcileReanalysis, selectConfirmed,
  type MeetingContactIssue,
} from "../../../application/MemoClarification.js";
import {
  isReplay,
  type AcceptedClarification,
  type AudioSource,
  type ClarificationReply,
  type CompletedVoiceMail,
  type VoiceMailHistory,
  type VoiceMailInput,
  type VoiceMailWorkflow,
} from "../../../application/ports.js";
import {
  VoiceMailThreadConflict, VoiceMailThreadNotAwaitingInput, VoiceMailThreadNotFound,
} from "../../../application/VoiceMailRequests.js";
import type { VoiceMailSteps } from "../../../application/VoiceMailSteps.js";
import { EmailAddress } from "../../../domain/EmailAddress.js";
import type { InputKind, MemoExtraction, StopReason, VoiceMailRunSnapshot } from "../../../domain/VoiceMailRun.js";

const VoiceMailState = Annotation.Root({
  threadId: Annotation<string>(),
  inputKind: Annotation<InputKind>(),
  inputText: Annotation<string | null>(),
  initialExtraction: Annotation<MemoExtraction | null>(),
  extraction: Annotation<MemoExtraction | null>(),
  clarifications: Annotation<AcceptedClarification[]>(),
  pendingReply: Annotation<AcceptedClarification | null>(),
  meetingContactIssue: Annotation<MeetingContactIssue | null>(),
  run: Annotation<VoiceMailRunSnapshot | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  steps: Annotation<string[]>(),
  fingerprint: Annotation<string | null>(),
});

type State = typeof VoiceMailState.State;

function configuration(threadId: string) {
  // Persist the completed first analysis before starting the one permitted reanalysis.
  return { configurable: { thread_id: threadId }, durability: "sync" as const };
}

/** Workflow adapter. Audio references belong to the current upload, never the checkpoint. */
export class LangGraphVoiceMailWorkflow implements VoiceMailWorkflow, VoiceMailHistory {
  private readonly graph;
  private readonly currentAudio = new Map<string, AudioSource>();

  constructor(s: VoiceMailSteps, checkpointer?: BaseCheckpointSaver) {
    const after = (name: string, operation: (state: State) => Promise<VoiceMailRunSnapshot>) =>
      async (state: State) => ({ run: await operation(state), steps: [...state.steps, name] });
    const setExtraction = (state: State, memo: MemoExtraction, step: string) => ({
      extraction: memo,
      run: s.start(state.threadId, memo, state.inputKind),
      steps: [...state.steps, step],
    });
    const afterAnalysis = (state: State) =>
      missingFields(extraction(state)).length ? "request_clarification" : "sync_contacts";

    this.graph = new StateGraph(VoiceMailState)
      .addNode("process_audio", async (state) => {
        const audio = this.currentAudio.get(state.threadId);
        if (!audio) throw new Error("No audio upload is available for analysis.");
        const memo = await s.analyzeAudio(audio);
        return { ...setExtraction(state, memo, "process_audio"), initialExtraction: memo };
      })
      .addNode("process_text", async (state) => {
        if (state.inputText === null) throw new Error("No text memo is available.");
        const memo = await s.analyzeText(state.inputText);
        return { ...setExtraction(state, memo, "process_text"), initialExtraction: memo };
      })
      .addNode("reprocess_audio", async (state) => {
        const first = extraction(state);
        const audio = this.currentAudio.get(state.threadId);
        let second: MemoExtraction | undefined;
        if (audio) {
          try {
            second = await s.analyzeAudio(audio, { transcript: first.transcript, missing: missingFields(first) });
          } catch {
            // The first extraction is already durable. If reanalysis fails,
            // let the user provide the unavailable fields.
          }
        }
        const memo = second ? reconcileReanalysis(first, second) : first;
        return setExtraction(state, memo, "reprocess_audio");
      })
      .addNode("request_clarification", pendingQuestion)
      .addNode("await_clarification", (state) => ({
        pendingReply: interrupt<unknown, AcceptedClarification>(current(state).reprompt),
      }))
      .addNode("apply_clarification", async (state) => {
        const pending = current(state).reprompt;
        const answer = state.pendingReply;
        if (!pending || !answer) throw new Error("Clarification question or answer is missing.");
        const previous = extraction(state);
        const priorClarifications = state.clarifications ?? [];
        const proposal = await s.clarify(previous, answer.text, pending.missing, priorClarifications.map(({ text }) => text));
        const correction = state.meetingContactIssue &&
          (!proposal.spokenEmail || !EmailAddress.isValidMeetingAddress(proposal.spokenEmail))
          ? requireRecipientConfirmation(proposal) : proposal;
        const memo = selectConfirmed(previous, correction, pending.missing);
        const clarifications = [...priorClarifications, answer];
        const updated = setExtraction(state, memo, "apply_clarification");
        if (missingFields(memo).length && clarifications.length >= pending.maxAttempts) {
          updated.run = clarificationResult(state.threadId, state.inputKind, memo, clarifications.length);
        }
        return { ...updated, clarifications, pendingReply: null };
      })
      .addNode("sync_contacts", async (state) => {
        const memo = extraction(state);
        const isMeeting = state.inputKind === "text" && memo.meetingIntent === true;
        const run = await s.syncContacts(current(state), isMeeting);
        const steps = [...state.steps, "sync_contacts"];
        const issue = isMeeting ? contactIssueFrom(run.stopReason) : null;
        if (!issue) return { run, steps, meetingContactIssue: null };
        const incomplete = requireRecipientConfirmation(memo);
        const answered = state.clarifications?.length ?? 0;
        if (answered >= maxClarificationAttempts) {
          return {
            run: clarificationResult(state.threadId, state.inputKind, incomplete, answered, issue),
            steps, extraction: incomplete, meetingContactIssue: null,
          };
        }
        return { run, steps, extraction: incomplete, meetingContactIssue: issue };
      })
      .addNode("critique_draft", after("critique_draft", (state) => s.critiqueDraft(current(state))))
      .addNode("refine_draft", after("refine_draft", (state) => s.refineDraft(current(state))))
      .addNode("send_email", async (state) => {
        const completed = await s.sendEmail(current(state), [...state.steps, "send_email"], state.fingerprint, state.clarifications ?? []);
        return { run: completed.result, steps: [...completed.steps] };
      })
      .addConditionalEdges(START, (state: State) => state.inputKind === "text" ? "process_text" : "process_audio",
        ["process_audio", "process_text"])
      .addConditionalEdges("process_audio", (state: State) =>
        missingFields(extraction(state)).length ? "reprocess_audio" : "sync_contacts", ["reprocess_audio", "sync_contacts"])
      .addConditionalEdges("process_text", afterAnalysis, ["request_clarification", "sync_contacts"])
      .addConditionalEdges("reprocess_audio", afterAnalysis, ["request_clarification", "sync_contacts"])
      .addEdge("request_clarification", "await_clarification")
      .addEdge("await_clarification", "apply_clarification")
      .addConditionalEdges("apply_clarification", (state: State) =>
        current(state).status === "needs_review" ? END : afterAnalysis(state), ["request_clarification", "sync_contacts", END])
      .addConditionalEdges("sync_contacts", (state: State) =>
        state.meetingContactIssue ? "request_clarification"
          : s.nextAction(current(state)) === "review" ? "critique_draft" : END,
      ["request_clarification", "critique_draft", END])
      .addConditionalEdges(
        "critique_draft",
        (state: State) => {
          const next = s.nextAction(current(state));
          if (next === "refine") return "refine_draft";
          if (next === "send") return "send_email";
          return END;
        },
        ["refine_draft", "send_email", END],
      )
      .addEdge("refine_draft", "critique_draft")
      .addEdge("send_email", END)
      .compile(checkpointer ? { checkpointer } : {});
  }

  async run(threadId: string, input: VoiceMailInput, fingerprint?: string): Promise<VoiceMailRunSnapshot> {
    const config = configuration(threadId);
    const checkpoint = await this.graph.getState(config);
    const pending = checkpoint.values;
    if (pending.threadId === threadId && pending.fingerprint !== (fingerprint ?? null)) {
      throw new VoiceMailThreadConflict("This thread already has a result for different input.");
    }
    if (pending.run?.status === "needs_input") return pending.run;
    if (pending.run && checkpoint.next.length === 0) return pending.run;
    if (pending.run && checkpoint.next.includes("reprocess_audio")) return this.recoverQuestion(threadId, true);
    if (pending.run && checkpoint.next.length > 0) return current(await this.graph.invoke(null, config));

    const typed = "kind" in input;
    if (!typed) this.currentAudio.set(threadId, input);
    try {
      return current(await this.graph.invoke({
        threadId, inputKind: typed ? "text" : "audio", inputText: typed ? input.text : null,
        initialExtraction: null, extraction: null, clarifications: [], pendingReply: null, meetingContactIssue: null, run: null, steps: [],
        fingerprint: fingerprint ?? null,
      }, config));
    } finally {
      if (!typed) this.currentAudio.delete(threadId);
    }
  }

  async clarify(threadId: string, answer: ClarificationReply): Promise<VoiceMailRunSnapshot> {
    const config = configuration(threadId);
    const checkpoint = await this.graph.getState(config);
    const state = checkpoint.values;
    if (!state.threadId) throw new VoiceMailThreadNotFound("No result exists for this thread.");
    if (isReplay(state.clarifications, answer)) {
      if (state.run?.status === "needs_input" || checkpoint.next.length === 0) return current(state);
      return current(await this.graph.invoke(null, config));
    }
    const reserved = checkpoint.next.includes("reprocess_audio");
    const awaitingQuestion = checkpoint.next.includes("request_clarification");
    const run = reserved || awaitingQuestion ? await this.recoverQuestion(threadId, reserved) : state.run;
    if (run?.status !== "needs_input" || !run.reprompt ||
      (answer.questionId !== undefined && answer.questionId !== run.reprompt.questionId)) {
      throw new VoiceMailThreadNotAwaitingInput("This thread is not waiting for that correction.");
    }
    const pendingReply = { text: answer.text, questionId: run.reprompt.questionId };
    if (checkpoint.next.includes("apply_clarification")) {
      // The previous analysis failed after the interrupt was consumed. An
      // explicit retry may replace that unanswered input.
      await this.graph.updateState(config, { pendingReply }, "await_clarification");
      return current(await this.graph.invoke(null, config));
    }
    return current(await this.graph.invoke(new Command({ resume: pendingReply }), config));
  }

  async findCompleted(threadId: string): Promise<CompletedVoiceMail | null> {
    const checkpoint = await this.graph.getState(configuration(threadId));
    const { values, next } = checkpoint;
    if (!this.currentAudio.has(threadId) &&
      (next.includes("reprocess_audio") || next.includes("request_clarification"))) {
      // A previous process reserved the retry but did not commit its result.
      // Project its deterministic question until the user resumes the graph.
      const pending = pendingQuestion(values);
      return { result: pending.run, steps: pending.steps, fingerprint: values.fingerprint ?? null };
    }
    const result = values.run;
    if (!result || (result.status !== "needs_input" &&
      (next.length > 0 || (result.status !== "sent" && result.status !== "needs_review")))) return null;
    return {
      result, steps: values.steps ?? [], fingerprint: values.fingerprint ?? null,
      clarifications: values.clarifications ?? [],
    };
  }

  private async recoverQuestion(threadId: string, reserved: boolean): Promise<VoiceMailRunSnapshot> {
    const config = configuration(threadId);
    // Route past the reserved reanalysis without accessing an expired WAV.
    if (reserved) await this.graph.updateState(config, {}, "reprocess_audio");
    return current(await this.graph.invoke(null, config));
  }
}

function pendingQuestion(state: State) {
  return {
    run: clarificationResult(
      state.threadId, state.inputKind, extraction(state), state.clarifications?.length ?? 0, state.meetingContactIssue,
    ),
    steps: [...state.steps, "request_clarification"],
  };
}

function contactIssueFrom(reason: StopReason | null): MeetingContactIssue | null {
  switch (reason) {
    case "recipient_unknown":
    case "recipient_email_invalid":
    case "recipient_conflict":
    case "recipient_ambiguous":
      return reason;
    default:
      return null;
  }
}

function requireRecipientConfirmation(memo: MemoExtraction): MemoExtraction {
  return {
    ...memo,
    uncertainFields: [...new Set([...(memo.uncertainFields ?? []), "recipient" as const])],
  };
}

function extraction(state: State): MemoExtraction {
  if (!state.extraction) throw new Error("Memo extraction is missing.");
  return state.extraction;
}

function current(state: State): VoiceMailRunSnapshot {
  if (!state.run) throw new Error("Run state is missing.");
  return state.run;
}
