import { describe, expect, it } from "vitest";
import { Contact } from "../src/domain/Contact.js";
import { DomainError } from "../src/domain/DomainError.js";
import { EmailAddress } from "../src/domain/EmailAddress.js";
import { QualityPolicy } from "../src/domain/QualityPolicy.js";
import { QualityScore } from "../src/domain/QualityScore.js";
import { RecipientResolver } from "../src/domain/RecipientResolver.js";
import { VoiceMailRun } from "../src/domain/VoiceMailRun.js";

const kim = Contact.create("김민수", EmailAddress.create("minsu.kim@example.com"));

describe("value objects", () => {
  it("normalizes and validates email", () => {
    expect(EmailAddress.create("  Minsu.Kim@Example.com ").value).toBe("minsu.kim@example.com");
    expect(() => EmailAddress.create("not-an-email")).toThrow(DomainError);
  });

  it("accepts only integer scores 1–5", () => {
    expect(QualityScore.of(4).passes()).toBe(true);
    expect(QualityScore.of(3).passes()).toBe(false);
    for (const bad of [0, 6, 3.5]) expect(() => QualityScore.of(bad)).toThrow(DomainError);
  });
});

describe("QualityPolicy", () => {
  const policy = new QualityPolicy();
  it.each([
    [4, 0, "send"],
    [3, 0, "refine"],
    [3, 1, "refine"],
    [3, 2, "send"],
    [5, 2, "send"],
  ] as const)("score %i after %i revisions → %s", (score, revisions, expected) => {
    expect(policy.decide(QualityScore.of(score), revisions)).toBe(expected);
  });

  it("honors an explicitly supplied review-at-exhaustion policy", () => {
    expect(new QualityPolicy(false).decide(QualityScore.of(2), 2)).toBe("needs_review");
  });
});

describe("RecipientResolver", () => {
  const r = new RecipientResolver();
  it("matches a single saved contact by name", () => {
    const res = r.resolve(" 김민수 ", null, [kim]);
    expect(res).toMatchObject({ resolved: true, change: { kind: "matched", email: "minsu.kim@example.com" } });
  });
  it("creates a contact from an explicitly spoken address", () => {
    const res = r.resolve("이서연", "seoyeon.lee@example.com", []);
    expect(res).toMatchObject({ resolved: true, change: { kind: "created", name: "이서연" } });
  });
  it("flags a conflicting spoken address and keeps the saved one", () => {
    expect(r.resolve("김민수", "other@example.com", [kim])).toMatchObject({ resolved: false, reason: "recipient_conflict" });
  });
  it("flags ambiguous, unknown, missing, and invalid recipients", () => {
    const twin = Contact.create("김민수", EmailAddress.create("minsu2@example.com"));
    expect(r.resolve("김민수", null, [kim, twin])).toMatchObject({ reason: "recipient_ambiguous" });
    expect(r.resolve("박지훈", null, [])).toMatchObject({ reason: "recipient_unknown" });
    expect(r.resolve(null, null, [])).toMatchObject({ reason: "recipient_missing" });
    expect(r.resolve("박지훈", "bad@", [])).toMatchObject({ reason: "recipient_email_invalid" });
  });
});

describe("VoiceMailRun lifecycle", () => {
  const extraction = {
    transcript: "t", recipientName: "김민수", spokenEmail: null, request: "r",
    dueDate: "2026-12-11", subject: "s", body: "b",
  };

  it("rejects transitions out of order", () => {
    const run = VoiceMailRun.start("t1", extraction);
    expect(() => run.recordReview(QualityScore.of(5), "ok")).toThrow(DomainError);
    expect(() => run.markSent("x")).toThrow(DomainError);
  });

  it("round-trips through a snapshot", () => {
    const run = VoiceMailRun.start("t1", extraction);
    run.bindRecipient(new RecipientResolver().resolve("김민수", null, [kim]));
    const restored = VoiceMailRun.restore(run.toSnapshot());
    expect(restored.nextAction()).toBe("review");
  });
});
