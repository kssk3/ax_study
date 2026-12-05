import { MemorySaver } from "@langchain/langgraph";
import { describe, expect, it } from "vitest";
import {
  AppendingRefiner,
  FixedAudioAnalyzer,
  InMemoryContactRepository,
  InMemoryMailSender,
  ScriptedCritic,
} from "../src/adapters/outbound/fake/FakeAdapters.js";
import { LangGraphVoiceMailWorkflow } from "../src/adapters/outbound/langgraph/LangGraphVoiceMailWorkflow.js";
import { ProcessVoiceMail } from "../src/application/ProcessVoiceMail.js";
import { VoiceMailSteps } from "../src/application/VoiceMailSteps.js";
import { Contact } from "../src/domain/Contact.js";
import { EmailAddress } from "../src/domain/EmailAddress.js";
import type { MemoExtraction } from "../src/domain/VoiceMailRun.js";

const base: MemoExtraction = {
  transcript: "김민수 팀장님께 보고서 검토를 금요일까지 부탁드려줘.",
  recipientName: "김민수",
  spokenEmail: null,
  request: "보고서 검토",
  dueDate: "2026-12-11",
  subject: "보고서 검토 요청",
  body: "보고서 검토 부탁드립니다.",
};
const audio = { uri: "fixtures/sample.wav", mimeType: "audio/wav" };

function build(scores: number[], extraction: Partial<MemoExtraction> = {}) {
  const contacts = new InMemoryContactRepository([
    Contact.create("김민수", EmailAddress.create("minsu.kim@example.com")),
  ]);
  const sender = new InMemoryMailSender();
  const steps = new VoiceMailSteps(
    new FixedAudioAnalyzer({ ...base, ...extraction }),
    contacts,
    new ScriptedCritic(scores),
    new AppendingRefiner(),
    sender,
  );
  const useCase = new ProcessVoiceMail(new LangGraphVoiceMailWorkflow(steps, new MemorySaver()));
  return { useCase, contacts, sender };
}

describe("LangGraph workflow (fixtures)", () => {
  it.each([
    [[4], 0, "sent"],
    [[3, 4], 1, "sent"],
    [[3, 3, 3], 2, "sent"],
  ] as const)("scores %j → %i revisions, %s", async (scores, revisions, status) => {
    const { useCase, sender } = build([...scores]);
    const run = await useCase.execute({ threadId: `t-${scores.join("")}`, audio });
    expect(run.revisionCount).toBe(revisions);
    expect(run.status).toBe(status);
    expect(sender.sent).toHaveLength(1);
    expect(run.stopReason).toBeNull();
  });

  it("first deliverable: known contact resolves and fake sender records one call", async () => {
    const { useCase, sender } = build([4]);
    const run = await useCase.execute({ threadId: "first", audio });
    expect(run).toMatchObject({
      status: "sent",
      recipientEmail: "minsu.kim@example.com",
      contactChange: { kind: "matched" },
      dispatchId: "sim-first",
      score: 4,
    });
    expect(sender.sent[0]?.to).toBe("minsu.kim@example.com");
  });

  it("registers a new contact from an explicitly spoken address", async () => {
    const { useCase, contacts } = build([5], { recipientName: "이서연", spokenEmail: "Seoyeon.Lee@example.com" });
    const run = await useCase.execute({ threadId: "new-contact", audio });
    expect(run.contactChange).toEqual({ kind: "created", name: "이서연", email: "seoyeon.lee@example.com" });
    expect(contacts.all()).toHaveLength(2);
  });

  it("retains the created-contact result when retrying after a later workflow failure", async () => {
    const contacts = new InMemoryContactRepository([
      Contact.create("김민수", EmailAddress.create("minsu.kim@example.com")),
    ]);
    let failOnce = true;
    const critic = {
      async review() {
        if (failOnce) { failOnce = false; throw new Error("temporary review outage"); }
        return { score: 4, feedback: "ok" };
      },
    };
    const steps = new VoiceMailSteps(
      new FixedAudioAnalyzer({ ...base, recipientName: "이서연", spokenEmail: "seoyeon.lee@example.com" }),
      contacts, critic, new AppendingRefiner(), new InMemoryMailSender(),
    );
    const useCase = new ProcessVoiceMail(new LangGraphVoiceMailWorkflow(steps, new MemorySaver()));
    const command = { threadId: "retry-created", audio, fingerprint: "same-wav" };
    await expect(useCase.execute(command)).rejects.toThrow("temporary review outage");
    const run = await useCase.execute(command);
    expect(run.contactChange).toEqual({ kind: "created", name: "이서연", email: "seoyeon.lee@example.com" });
    expect(contacts.all().filter((c) => c.name === "이서연")).toHaveLength(1);
  });

  it("stops before review and sending when the recipient is unresolved", async () => {
    const { useCase, sender } = build([5], { recipientName: "박지훈" });
    const run = await useCase.execute({ threadId: "unknown", audio });
    expect(run).toMatchObject({ status: "needs_review", stopReason: "recipient_unknown", score: null });
    expect(sender.sent).toHaveLength(0);
  });

  it("repeated contact registration does not duplicate the contact", async () => {
    const { useCase, contacts } = build([5], { recipientName: "이서연", spokenEmail: "seoyeon.lee@example.com" });
    await useCase.execute({ threadId: "dup-1", audio });
    await useCase.execute({ threadId: "dup-2", audio });
    expect(contacts.all().filter((c) => c.name === "이서연")).toHaveLength(1);
  });
});
