// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { VoiceMailService } from "../src/application/VoiceMailService.js";
import { explainReprompt } from "../src/domain/RepromptHelp.js";
import type { VoiceMailResult } from "../src/domain/VoiceMail.js";
import { App } from "../src/ui/App.js";

/** The backend's answer to "김민지(minjikim)에게 2026-12-05일 회의 내용 보내줘" in demo mode. */
function pending(transcript: string, missing: ("recipient" | "request" | "dueDate")[], extra: Partial<VoiceMailResult> = {}): VoiceMailResult {
  return {
    threadId: "help-1", status: "needs_input", stopReason: missing.includes("recipient") ? "recipient_missing" : "request_missing",
    recipientName: null, recipientEmail: null, subject: "", body: "", dueDate: null, score: null, feedback: null,
    revisionCount: 0, contactChange: null, inputKind: "text", transcript,
    reprompt: { questionId: "question-1", question: "수신자 이름과 필요한 경우 이메일 주소, 메일의 용건을(를) 알려 주세요.", missing, attempt: 1, maxAttempts: 2 },
    ...extra,
  };
}

const USER_SENTENCE = "김민지(minjikim)에게 2026-12-05일 회의 내용 보내줘";

describe("reprompt guidance", () => {
  it("explains the incomplete email and the command-only request, and suggests an answer", () => {
    const help = explainReprompt(pending(USER_SENTENCE, ["recipient", "request"]));
    const recipient = help.items.find((i) => i.field === "recipient")!;
    const request = help.items.find((i) => i.field === "request")!;
    expect(recipient.problem).toContain("'minjikim'는 이메일 주소가 아닙니다");
    expect(request.problem).toContain("'보내 줘'");
    expect(help.suggestion).toBe(
      "받는 사람은 김민지(minjikim@회사도메인.com)입니다. 2026-12-05 회의 내용을 전달드리니 확인해 주세요.",
    );
    expect(help.placeholder).toBe("회사도메인.com");
    expect(help.understood.map((u) => u.value)).toEqual([null, null, null, null]);
  });

  it("only the request is missing: shows the recognised recipient and suggests just the request", () => {
    const help = explainReprompt(pending("김민지(minjikim@example.com)에게 회의 자료 보내줘", ["request"], {
      recipientName: "김민지",
    }));
    expect(help.items.map((i) => i.field)).toEqual(["request"]);
    expect(help.understood[0]).toEqual({ label: "받는 사람", value: "김민지" });
    expect(help.suggestion).toBe("회의 자료를 전달드리니 확인해 주세요.");
    expect(help.placeholder).toBeNull();
  });

  it("names an English recipient as unsupported and covers a noisy recording", () => {
    expect(explainReprompt(pending("Tom(tom@example.com) 님께 자료를 공유해 주세요.", ["recipient"])).items[0]!.problem)
      .toContain("영문 이름 'Tom'");
    const noisy = explainReprompt(pending("[잡음] 님에게 이메일을 써 주세요.", ["recipient"], { stopReason: "unclear_input", inputKind: "audio" }));
    expect(noisy.items[0]!.field).toBe("audio");
  });

  it.each([
    ["recipient_unknown", "김민지(minjikim)한테 내일 오후 3시에 만나자고 메일로 보내줘", /주소록/],
    ["recipient_email_invalid", "김민지(minjikim@example)한테 내일 오후 3시에 만나자고 메일로 보내줘", /형식/],
    ["recipient_conflict", "김민지(other@example.com)한테 내일 오후 3시에 만나자고 메일로 보내줘", /다릅니다/],
    ["recipient_ambiguous", "김민지한테 내일 오후 3시에 만나자고 메일로 보내줘", /여러/],
  ])("uses the server's %s reason and asks for the complete address without generating one", (stopReason, transcript, reason) => {
    const help = explainReprompt(pending(transcript, ["recipient"], { stopReason, recipientName: "김민지" }));
    const recipient = help.items.find((item) => item.field === "recipient");
    expect(recipient?.problem).toMatch(reason);
    expect(recipient?.howTo).toContain("이메일 주소");
    expect(recipient?.howTo).not.toContain("이름(이메일)");
    expect(help.suggestion).toBeNull();
    expect(help.placeholder).toBeNull();
  });

  it("keeps ordinary request guidance when the memo mentions meeting content", () => {
    const result = pending("김민지에게 고객 만남 내용을 메일로 보내줘", ["request"], { recipientName: "김민지" });
    result.reprompt!.question = "메일의 용건을(를) 알려 주세요.";
    const help = explainReprompt(result);
    expect(help.items[0]?.label).toBe("용건");
    expect(help.items[0]?.howTo).not.toContain("날짜와 시간");
    expect(help.suggestion).toContain("고객 만남 내용");
  });

  it.each([
    "김민지한테 내일 3시에 만나자고 메일로 보내줘",
    "김민지한테 내일 오후 3시에 만나지 말자고 메일로 보내줘",
  ])("follows the server's schedule question without implying audio noise or inventing a reply for %s", (transcript) => {
    const result = pending(transcript, ["request"], {
      stopReason: "unclear_input", recipientName: "김민지",
    });
    result.reprompt!.question = "만나는 날짜와 시간을 확인해 주세요. 예: 내일 오후 3시에 만나자.";
    const help = explainReprompt(result);
    expect(help.items.map((item) => item.field)).toEqual(["request"]);
    expect(help.items[0]?.label).toContain("시간");
    expect(help.items[0]?.howTo).toContain("내일 오후");
    expect(help.items[0]?.howTo).not.toContain("~해 주세요");
    expect(help.suggestion).toBeNull();
  });
});

describe("reprompt card UI", () => {
  it("shows understood values, reasons, and fills the example answer with the placeholder selected", async () => {
    document.body.innerHTML = '<main id="app"></main>';
    const root = document.getElementById("app")!;
    const result = pending(USER_SENTENCE, ["recipient", "request"]);
    const api = {
      config: async () => ({ audioMode: "demo" }) as { audioMode: unknown },
      process: async () => result,
      processText: async () => result,
      clarify: async () => result,
      history: async () => ({ threadId: "help-1", result, steps: [] }),
    };
    const app = new App(root, new VoiceMailService(api), () => "help-1");
    await app.ready;
    const radio = root.querySelector<HTMLInputElement>('input[name="input-mode"][value="text"]')!;
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
    root.querySelector<HTMLTextAreaElement>("#memo-text")!.value = USER_SENTENCE;
    await app.submit();

    const card = root.querySelector<HTMLElement>("#result .card")!;
    expect(card.querySelectorAll(".understood dd.missing").length).toBe(4);
    expect(card.querySelector('[data-field="recipient"]')?.textContent).toContain("이메일 주소가 아닙니다");
    expect(card.querySelector('[data-field="request"]')?.textContent).toContain("'보내 줘'");
    expect(card.querySelector(".placeholder-note")?.textContent).toContain("회사도메인.com");

    const answer = card.querySelector<HTMLTextAreaElement>(".clarify-text")!;
    card.querySelector<HTMLButtonElement>(".fill-suggestion")!.click();
    expect(answer.value).toContain("김민지(minjikim@회사도메인.com)");
    expect(answer.value.slice(answer.selectionStart, answer.selectionEnd)).toBe("회사도메인.com");
  });
});
