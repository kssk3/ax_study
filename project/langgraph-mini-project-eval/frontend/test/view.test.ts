import { describe, expect, it } from "vitest";
import { ResultView, type VoiceMailResult } from "../src/domain/VoiceMail.js";

const base: VoiceMailResult = {
  threadId: "t", status: "simulated_sent", stopReason: null, recipientName: "서지아",
  recipientEmail: "jia.seo@example.com", subject: "s", body: "b", dueDate: "2026-12-09",
  score: 4, feedback: null, revisionCount: 0, contactChange: { kind: "matched", name: "서지아", email: "jia.seo@example.com" },
};

describe("ResultView recipient label", () => {
  it("shows name and address when resolved", () => {
    expect(new ResultView(base).recipientLabel).toBe("서지아 <jia.seo@example.com>");
  });
  it("marks a recognized but unresolved name, e.g. a misheard 서재아", () => {
    const v = new ResultView({ ...base, status: "needs_review", stopReason: "recipient_unknown", recipientName: "서재아", recipientEmail: null, contactChange: null, score: null });
    expect(v.recipientLabel).toBe("서재아 (인식된 이름 · 주소 미확인)");
    expect(v.reasonLabel).toBe("주소록에 없는 수신자");
  });
  it("shows 없음 when nothing was recognized", () => {
    expect(new ResultView({ ...base, recipientName: null, recipientEmail: null }).recipientLabel).toBe("없음");
  });
});

describe("ResultView policy A note", () => {
  it("flags a send that reached the 2-revision limit below the passing score", () => {
    const v = new ResultView({ ...base, score: 3, revisionCount: 2 });
    expect(v.isSimulatedSend).toBe(true);
    expect(v.limitNote).toBe("품질 기준(4점) 미달 · 보완 2회 한도에 도달해 발송됨 (과제 Step 3 규칙)");
  });
  it("has no note for a passing send or a hold", () => {
    expect(new ResultView(base).limitNote).toBeNull();
    expect(new ResultView({ ...base, status: "needs_review", score: 3, revisionCount: 2 }).limitNote).toBeNull();
  });
});

import { isValidThreadId } from "../src/domain/VoiceMail.js";

describe("thread_id rule matches the backend (^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$)", () => {
  it("accepts 1 to 128 chars starting with a letter or digit", () => {
    expect(isValidThreadId("a")).toBe(true);
    expect(isValidThreadId("9.x_y-z")).toBe(true);
    expect(isValidThreadId("a".repeat(65))).toBe(true);
    expect(isValidThreadId("a".repeat(128))).toBe(true);
  });
  it("rejects a leading period, underscore, or hyphen, 129+ chars, and other characters", () => {
    for (const bad of ["-a", ".a", "_a", "", "a".repeat(129), "a b", "가나"]) {
      expect(isValidThreadId(bad)).toBe(false);
    }
  });
});
