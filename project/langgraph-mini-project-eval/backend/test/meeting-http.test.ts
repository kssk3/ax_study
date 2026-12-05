import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DemoTextAnalyzer } from "../src/adapters/outbound/fake/DemoTextAnalyzer.js";
import { InMemoryContactRepository, InMemoryMailSender } from "../src/adapters/outbound/fake/FakeAdapters.js";
import type { TextAnalyzer } from "../src/application/ports.js";
import { buildVoiceMailApp } from "../src/bootstrap/httpApp.js";
import { Contact } from "../src/domain/Contact.js";
import { EmailAddress } from "../src/domain/EmailAddress.js";
import type { MemoExtraction } from "../src/domain/VoiceMailRun.js";

const fixtureDirectory = join(import.meta.dirname, "../../evaluation/fixtures");
const recipient = "김민지";
const savedAddress = "minji@example.com";
const otherAddress = "other@example.com";
const subject = "만남 시간 확인";
const request = "2026년 12월 6일에 몇 시에 만날까요?";
const apps: ReturnType<typeof buildVoiceMailApp>[] = [];

function buildMeeting(options: {
  spokenEmail?: string;
  saved?: readonly string[];
  scheduleQuestion?: string;
  input?: string;
  textAnalyzer?: TextAnalyzer;
} = {}) {
  const contacts = new InMemoryContactRepository((options.saved ?? []).map((email) =>
    Contact.create(recipient, EmailAddress.create(email))));
  const sender = new InMemoryMailSender();
  const memo = {
    transcript: "김민지한테 내일 몇 시에 만날까 메일로 보내줘",
    recipientName: recipient,
    spokenEmail: options.spokenEmail ?? null,
    request: options.scheduleQuestion ? null : request,
    dueDate: null,
    subject,
    body: `안녕하세요.\n${request}`,
    meetingIntent: true as const,
    ...(options.scheduleQuestion ? { scheduleQuestion: options.scheduleQuestion } : {}),
  } satisfies MemoExtraction & { meetingIntent: true; scheduleQuestion?: string };
  const analyzer: TextAnalyzer = {
    async analyze() { return memo; },
    async clarify(previous, text) {
      return {
        ...previous,
        spokenEmail: text === recipient ? null : text,
        uncertainFields: [],
      };
    },
  };
  const app = buildVoiceMailApp({ fixtureDirectory, contacts, sender, textAnalyzer: options.textAnalyzer ?? analyzer });
  apps.push(app);
  const threadId = "meeting-contact";
  const url = `/v1/voice-mail/${threadId}`;
  const process = () => app.inject({
    method: "POST",
    url: "/v1/voice-mail/process",
    payload: { thread_id: threadId, text: options.input ?? memo.transcript },
  });
  const history = () => app.inject(`${url}/history`);
  const clarify = (text: string, questionId: string) => app.inject({
    method: "POST",
    url: `${url}/clarify`,
    payload: { text, questionId },
  });
  return { contacts, sender, process, history, clarify };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

describe("casual meeting contact workflow", () => {
  it.each(["person@example.com!", "person@example..com", "person@-studio.example.com"])(
    "holds a parenthetical address with an invalid domain in real meeting input (%s)",
    async (address) => {
      const input = `박지민(${address})한테 내일 오후 3시에 만나자고 메일로 보내줘`;
      const textAnalyzer = new DemoTextAnalyzer(() => new Date("2026-12-05T06:05:00Z"));
      const { contacts, sender, process } = buildMeeting({ input, textAnalyzer });
      expect((await process()).json()).toMatchObject({
        status: "needs_input", stopReason: "recipient_email_invalid", recipientName: "박지민",
        recipientEmail: null, reprompt: { missing: ["recipient"] },
      });
      expect(contacts.all()).toHaveLength(0);
      expect(sender.sent).toHaveLength(0);
    },
  );

  it("retains the meeting through an invalid reply, then dispatches once to a valid explicit address", async () => {
    const { contacts, sender, process, clarify } = buildMeeting();
    const first = (await process()).json();
    const second = (await clarify("person@example.com!", first.reprompt.questionId)).json();
    expect(second).toMatchObject({ status: "needs_input", recipientEmail: null, reprompt: { attempt: 2 } });
    expect(contacts.all()).toHaveLength(0);
    expect(sender.sent).toHaveLength(0);
    const address = "person+meeting@studio.example.com";
    const complete = (await clarify(address, second.reprompt.questionId)).json();
    expect(complete).toMatchObject({
      status: "simulated_sent", recipientEmail: address, subject, body: expect.stringContaining(request),
    });
    expect(sender.sent).toHaveLength(1);
  });

  it("asks an unknown recipient's email, then resumes the same meeting once with the supplied address", async () => {
    const { contacts, sender, process, history, clarify } = buildMeeting();
    const pending = (await process()).json();
    expect(pending).toMatchObject({
      status: "needs_input", stopReason: "recipient_unknown", recipientName: recipient,
      reprompt: { missing: ["recipient"], question: expect.stringContaining("이메일 주소") },
      dueDate: null, subject, body: expect.stringContaining(request),
    });
    expect(sender.sent).toHaveLength(0);
    expect(contacts.all()).toHaveLength(0);
    expect((await history()).json().result).toEqual(pending);
    const { questionId } = pending.reprompt;
    const complete = (await clarify(savedAddress, questionId)).json();
    expect(complete).toMatchObject({
      status: "simulated_sent", recipientEmail: savedAddress, subject, body: expect.stringContaining(request),
      contactChange: { kind: "created" },
    });
    expect((await clarify(savedAddress, questionId)).json()).toEqual(complete);
    expect(contacts.all()).toHaveLength(1);
    expect(sender.sent).toHaveLength(1);
  });

  it.each([
    ["minji@example", "recipient_email_invalid", recipient],
    [otherAddress, "recipient_conflict", "another-conflict@example.com"],
  ])("continues waiting for an explicit address when supplied %s fails lookup", async (spokenEmail, stopReason, lastReply) => {
    const { contacts, sender, process, clarify } = buildMeeting({ spokenEmail, saved: [savedAddress] });
    const first = (await process()).json();
    expect(first).toMatchObject({ status: "needs_input", stopReason, recipientEmail: null, reprompt: { attempt: 1 } });
    const second = (await clarify(recipient, first.reprompt.questionId)).json();
    expect(second).toMatchObject({ status: "needs_input", stopReason, recipientEmail: null, reprompt: { attempt: 2 } });
    expect((await clarify(savedAddress, first.reprompt.questionId)).statusCode).toBe(409);
    const exhausted = (await clarify(lastReply, second.reprompt.questionId)).json();
    expect(exhausted).toMatchObject({ status: "needs_review", stopReason: "clarification_exhausted", recipientEmail: null });
    expect(contacts.all().map(({ email }) => email.value)).toEqual([savedAddress]);
    expect(sender.sent).toHaveLength(0);
  });

  it("requires a choice for duplicate names and resumes when one saved address is stated", async () => {
    const { contacts, sender, process, clarify } = buildMeeting({ saved: [savedAddress, otherAddress] });
    const pending = (await process()).json();
    expect(pending).toMatchObject({
      status: "needs_input", stopReason: "recipient_ambiguous", reprompt: { missing: ["recipient"] },
    });
    expect(sender.sent).toHaveLength(0);
    const complete = (await clarify(otherAddress, pending.reprompt.questionId)).json();
    expect(complete).toMatchObject({
      status: "simulated_sent", recipientEmail: otherAddress, contactChange: { kind: "matched" },
    });
    expect(contacts.all()).toHaveLength(2);
    expect(sender.sent).toHaveLength(1);
  });

  it("reuses a single stored contact when the meeting does not supply an email", async () => {
    const { contacts, sender, process } = buildMeeting({ saved: [savedAddress] });
    expect((await process()).json()).toMatchObject({
      status: "simulated_sent", recipientEmail: savedAddress, contactChange: { kind: "matched" },
    });
    expect(contacts.all()).toHaveLength(1);
    expect(sender.sent).toHaveLength(1);
  });

  it("shows the parser's specific calendar question when the meeting time is unresolved", async () => {
    const question = "오전과 오후 중 어느 시간인지 알려 주세요.";
    const { contacts, sender, process } = buildMeeting({ scheduleQuestion: question, saved: [savedAddress] });
    expect((await process()).json()).toMatchObject({
      status: "needs_input", reprompt: { missing: ["request"], question },
    });
    expect(contacts.all()).toHaveLength(1);
    expect(sender.sent).toHaveLength(0);
  });
});
