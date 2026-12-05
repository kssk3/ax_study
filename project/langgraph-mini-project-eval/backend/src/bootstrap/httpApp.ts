import { MemorySaver, type BaseCheckpointSaver } from "@langchain/langgraph";
import { createVoiceMailHttp } from "../adapters/inbound/http/voiceMailHttp.js";
import {
  AppendingRefiner, InMemoryContactRepository, InMemoryMailSender, ScriptedCritic,
} from "../adapters/outbound/fake/FakeAdapters.js";
import { DemoTextAnalyzer } from "../adapters/outbound/fake/DemoTextAnalyzer.js";
import { FixtureAudioAnalyzer } from "../adapters/outbound/fake/FixtureAudioAnalyzer.js";
import { LangGraphVoiceMailWorkflow } from "../adapters/outbound/langgraph/LangGraphVoiceMailWorkflow.js";
import { ProcessVoiceMail } from "../application/ProcessVoiceMail.js";
import { VoiceMailRequests } from "../application/VoiceMailRequests.js";
import { VoiceMailSteps } from "../application/VoiceMailSteps.js";
import type { AudioAnalyzer, ContactRepository, DraftCritic, DraftRefiner, MailSender, TextAnalyzer, VoiceMailHistory } from "../application/ports.js";
import { Contact } from "../domain/Contact.js";
import { EmailAddress } from "../domain/EmailAddress.js";

export interface VoiceMailAppOptions {
  fixtureDirectory: string;
  audioMode?: "demo" | "gemini";
  analyzer?: AudioAnalyzer;
  textAnalyzer?: TextAnalyzer;
  critic?: DraftCritic;
  refiner?: DraftRefiner;
  contacts?: ContactRepository;
  sender?: MailSender;
  createHistory?: (checkpoints: VoiceMailHistory) => VoiceMailHistory;
  checkpointer?: BaseCheckpointSaver;
  dispatchLog?: (line: string) => void;
  webOrigins?: readonly string[];
  logger?: boolean;
}

export function buildVoiceMailApp(options: VoiceMailAppOptions) {
  const steps = new VoiceMailSteps(
    options.analyzer ?? new FixtureAudioAnalyzer(),
    options.contacts ?? new InMemoryContactRepository([demoContact]),
    options.critic ?? new ScriptedCritic([4]),
    options.refiner ?? new AppendingRefiner(),
    options.sender ?? new InMemoryMailSender(options.dispatchLog),
    undefined,
    options.textAnalyzer ?? new DemoTextAnalyzer(),
  );
  const workflow = new LangGraphVoiceMailWorkflow(steps, options.checkpointer ?? new MemorySaver());
  const history = options.createHistory?.(workflow) ?? workflow;
  return createVoiceMailHttp(new VoiceMailRequests(new ProcessVoiceMail(workflow), history), {
    ...options, audioMode: options.audioMode ?? "demo",
  });
}

export const demoContact = Contact.create("서지아", EmailAddress.create("jia.seo@example.com"));
