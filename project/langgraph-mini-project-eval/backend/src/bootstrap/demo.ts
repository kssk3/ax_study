// First deliverable: one backend-only LangGraph run with fixed extraction,
// an in-memory address book, a passing score, and a fake sender.
import { MemorySaver } from "@langchain/langgraph";
import {
  AppendingRefiner,
  FixedAudioAnalyzer,
  InMemoryContactRepository,
  InMemoryMailSender,
  ScriptedCritic,
} from "../adapters/outbound/fake/FakeAdapters.js";
import { LangGraphVoiceMailWorkflow } from "../adapters/outbound/langgraph/LangGraphVoiceMailWorkflow.js";
import { ProcessVoiceMail } from "../application/ProcessVoiceMail.js";
import { VoiceMailSteps } from "../application/VoiceMailSteps.js";
import { Contact } from "../domain/Contact.js";
import { EmailAddress } from "../domain/EmailAddress.js";

const steps = new VoiceMailSteps(
  new FixedAudioAnalyzer({
    transcript: "김민수 팀장님께 3분기 보고서 검토를 금요일까지 부탁드린다고 메일 보내줘.",
    recipientName: "김민수",
    spokenEmail: null,
    request: "3분기 보고서 검토",
    dueDate: "2026-12-11",
    subject: "3분기 보고서 검토 요청",
    body: "김민수 팀장님, 3분기 보고서 검토를 12월 11일(금)까지 부탁드립니다.",
  }),
  new InMemoryContactRepository([Contact.create("김민수", EmailAddress.create("minsu.kim@example.com"))]),
  new ScriptedCritic([4]),
  new AppendingRefiner(),
  new InMemoryMailSender(console.log),
);

const useCase = new ProcessVoiceMail(new LangGraphVoiceMailWorkflow(steps, new MemorySaver()));
const result = await useCase.execute({
  threadId: "demo-1",
  audio: { uri: "fixtures/demo.wav", mimeType: "audio/wav" },
});
console.log(JSON.stringify(result, null, 2));
