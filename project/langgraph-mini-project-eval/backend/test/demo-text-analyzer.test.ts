import { describe, expect, it } from "vitest";
import { DemoTextAnalyzer } from "../src/adapters/outbound/fake/DemoTextAnalyzer.js";

const analyzer = new DemoTextAnalyzer();

describe("local typed memo and clarification", () => {
  it("uses the supplied recipient, request and absolute date", async () => {
    const memo = "서지아 님께 2026년 12월 9일까지 회의 안건 초안을 검토하고 의견을 회신해 주세요.";
    expect(await analyzer.analyze(memo)).toMatchObject({
      transcript: memo,
      recipientName: "서지아",
      request: expect.stringContaining("회의 안건 초안을 검토하고 의견을 회신"),
      dueDate: "2026-12-09",
      body: expect.stringContaining("2026-12-09"),
      uncertainFields: [],
    });
  });

  it("reads a complete later parenthetical recipient clause without treating an unrelated email as an address", async () => {
    const request = "회의 자료를 공유해 주세요.";
    const memo = `${request} 받는 사람은(서지아)입니다.`;
    expect(await analyzer.analyze(memo)).toMatchObject({
      transcript: memo, recipientName: "서지아", spokenEmail: null, request, dueDate: null, uncertainFields: [],
    });
    const withUnrelatedEmail = "안내 주소 contact@example.org도 공유해 주세요. 받는 사람은 서지아입니다.";
    expect(await analyzer.analyze(withUnrelatedEmail)).toMatchObject({
      recipientName: "서지아", spokenEmail: null,
      request: "안내 주소 contact@example.org도 공유해 주세요.",
    });
  });

  it.each([
    "회의 자료를 공유해 주세요. 받는 사람은(서지아)가 아닙니다.",
    "회의 자료를 공유해 주세요. 받는 사람은(서지아)?",
    "김민수 님께 회의 자료를 공유해 주세요. 받는 사람은(서지아)입니다.",
    "회의 자료를 공유해 주세요. 받는 사람은(서지아) 또는 김민수입니다.",
  ])("leaves a competing or negated later labeled recipient unresolved in %s", async (memo) => {
    expect(await analyzer.analyze(memo)).toMatchObject({
      recipientName: null, spokenEmail: null, request: "회의 자료를 공유해 주세요.", uncertainFields: ["recipient"],
    });
  });

  it.each([
    ["수신자는 서지아 2026년 12월 9일까지 회의 자료를 공유해 주세요.", null],
    ["수신자는 서지아 2026년 12월 9일까지. 회의 자료를 공유해 주세요.", null],
    ["수신자는 서지아(jia@example.org) 2026-12-09까지 회의 자료를 공유해 주세요.", "jia@example.org"],
  ])("keeps the named recipient, full deadline and task in the dated opening %s", async (memo, email) => {
    expect(await analyzer.analyze(memo)).toMatchObject({
      recipientName: "서지아", spokenEmail: email, dueDate: "2026-12-09",
      request: "회의 자료를 공유해 주세요.", uncertainFields: [],
    });
  });

  it.each([
    ["수신자는 서지아 12월 9일까지. 회의 자료를 공유해 주세요.", null, ["dueDate"]],
    ["수신자는 서지아 다음 주 금요일까지 회의 자료를 공유해 주세요.", null, ["dueDate"]],
    ["수신자는 서지아(jia@example.org) 내일까지 회의 자료를 공유해 주세요.", "jia@example.org", ["dueDate"]],
    ["수신자는 서지아 회의 자료를 공유해 주세요.", null, []],
  ])("preserves the existing opening recipient and deadline handling in %s", async (memo, email, uncertainFields) => {
    expect(await analyzer.analyze(memo)).toMatchObject({
      recipientName: "서지아", spokenEmail: email, request: "회의 자료를 공유해 주세요.",
      dueDate: null, uncertainFields,
    });
  });

  it("pauses for a conflicting later label without dropping the known task or deadline context", async () => {
    const memo = "수신자는 서지아 12월 9일까지 회의 자료를 공유해 주세요. 받는 사람은(김민수)입니다.";
    expect(await analyzer.analyze(memo)).toMatchObject({
      recipientName: null, spokenEmail: null, request: "회의 자료를 공유해 주세요.",
      dueDate: null, uncertainFields: ["recipient", "dueDate"],
    });
  });

  it.each([
    "회의 자료를 공유해 주세요. 받는 사람은(서지아)입니다. 서지아는 아니에요.",
    "회의 자료를 공유해 주세요. 서지아 님은 아닙니다. 받는 사람은(서지아)입니다.",
  ])("keeps a later labeled name pending when an adjacent plain clause denies it in %s", async (memo) => {
    const extraction = await analyzer.analyze(memo);
    expect(extraction).toMatchObject({
      recipientName: null, spokenEmail: null, request: "회의 자료를 공유해 주세요.", uncertainFields: ["recipient"],
    });
    expect(await analyzer.clarify(extraction, "받는 사람은 서지아입니다.", ["recipient"])).toMatchObject({
      recipientName: "서지아", request: "회의 자료를 공유해 주세요.", uncertainFields: [],
    });
  });

  it("preserves a complete unmarked opening recipient label", async () => {
    expect(await analyzer.analyze("수신자 서지아. 회의 자료를 공유해 주세요.")).toMatchObject({
      recipientName: "서지아", request: "회의 자료를 공유해 주세요.", uncertainFields: [],
    });
  });

  it.each(["입니다 ", "입니다, "])(
    "preserves a confirmed opening label followed by a request at the %s boundary",
    async (boundary) => {
      expect(await analyzer.analyze(`받는 사람은 서지아${boundary}회의 자료를 공유해 주세요.`)).toMatchObject({
        recipientName: "서지아", request: "회의 자료를 공유해 주세요.", uncertainFields: [],
      });
    },
  );

  it("keeps the action in a comma-only opening without confirming an ambiguous name", async () => {
    const opening = "받는 사람은 서지아, 회의 자료를 공유해 주세요.";
    expect(await analyzer.analyze(opening)).toMatchObject({
      recipientName: null, spokenEmail: null, request: "회의 자료를 공유해 주세요.", uncertainFields: ["recipient"],
    });
    for (const alternative of [
      "받는 사람은 서지아, 김민수입니다 회의 자료를 공유해 주세요.",
      "받는 사람은 서지아입니다, 아니고 김민수에게 회의 자료를 공유해 주세요.",
    ]) {
      expect(await analyzer.analyze(alternative)).toMatchObject({
        recipientName: null, spokenEmail: null, uncertainFields: ["recipient"],
      });
    }
  });

  it("accepts a routine meeting-postponement request without inferring a date", async () => {
    const task = "회의를 미뤄 주세요.";
    const recipient = "서지아 님께";
    const previous = await analyzer.analyze(`${recipient} 메일 보내 주세요.`);
    expect(previous.request).toBeNull();
    expect(await analyzer.analyze(`${recipient} ${task}`)).toMatchObject({
      recipientName: "서지아", request: task, dueDate: null, body: expect.stringContaining(task), uncertainFields: [],
    });
    expect(await analyzer.clarify(previous, task, ["request"])).toMatchObject({
      recipientName: "서지아", request: task, dueDate: null,
    });
    expect(await analyzer.analyze(`${recipient} 회의를 미뤄 달라고 하지 마세요.`)).toMatchObject({ request: null });
  });

  it.each(["회의를 미뤄?", "회의를 미뤄 달라고 하지 마세요."])(
    "does not draft a mail from an uncertain or negated postponement in %s",
    async (task) => {
      expect(await analyzer.analyze(`서지아 님께 ${task}`)).toMatchObject({
        recipientName: "서지아", request: null, subject: "", body: "",
      });
    },
  );

  it("keeps a date mention unresolved and leaves an absent deadline unset", async () => {
    const base = "서지아 님에게 회의 안건을 검토해 달라고 메일 보내줘.";
    const previous = await analyzer.analyze(base);
    expect(previous.dueDate).toBeNull();
    expect(previous.uncertainFields).toEqual([]);

    const relative = await analyzer.analyze("서지아 님에게 다음 주 금요일까지 회의 안건을 검토해 달라고 메일 보내줘.");
    expect(relative).toMatchObject({ dueDate: null, uncertainFields: ["dueDate"] });
    const confirmed = await analyzer.clarify(relative, "2026-12-11입니다.", ["dueDate"]);
    expect(confirmed).toMatchObject({
      dueDate: "2026-12-11", request: relative.request, uncertainFields: [],
    });
    expect(confirmed.body).not.toContain("다음 주 금요일");
  });

  it("uses a focused reply for a missing recipient without replacing the request", async () => {
    const previous = await analyzer.analyze("회의 안건 초안을 검토하고 의견을 회신해 주세요.");
    expect(previous).toMatchObject({ recipientName: null });
    expect(await analyzer.clarify(previous, "받는 사람은 서지아입니다.", ["recipient"])).toMatchObject({
      recipientName: "서지아", request: previous.request, transcript: previous.transcript,
    });
  });

  it("does not invent a recipient or follow unrelated details in a correction", async () => {
    const previous = await analyzer.analyze("서지아 님께 메일을 써 주세요.");
    expect(previous).toMatchObject({ recipientName: "서지아", request: null });
    const correction = await analyzer.clarify(
      previous, "김민수 님에게 예산표를 검토해 주세요.", ["request"],
    );
    expect(correction).toMatchObject({ recipientName: "서지아", dueDate: null });
    expect(correction.request).toContain("예산표를 검토");
    expect(correction.body).not.toContain("김민수");
    const unknown = await analyzer.analyze("메일 보내.");
    expect(unknown).toMatchObject({ recipientName: null, request: null, dueDate: null });
  });

  it("preserves event dates and unrelated addresses without treating either as routing data", async () => {
    const memo = "서지아 님께 2026-12-09 회의 자료와 contact@example.org 정보를 공유해 주세요.";
    const parsed = await analyzer.analyze(memo);
    expect(parsed).toMatchObject({ recipientName: "서지아", spokenEmail: null, dueDate: null, uncertainFields: [] });
    expect(parsed.request).toContain("2026-12-09 회의 자료");
    expect(parsed.request).toContain("contact@example.org");
  });

  it("accepts an adjacent recipient email and waits for a real name after uncertainty", async () => {
    const named = await analyzer.analyze("홍길동(hong@example.org) 님께 안건을 검토해 주세요.");
    expect(named).toMatchObject({ recipientName: "홍길동", spokenEmail: "hong@example.org" });
    const previous = await analyzer.analyze("회의 안건 초안을 검토해 주세요.");
    expect(await analyzer.clarify(previous, "모르겠어요", ["recipient"])).toMatchObject({ recipientName: null });
    expect(await analyzer.clarify(previous, "잘 모르겠어요", ["recipient"])).toMatchObject({ recipientName: null });
    expect(await analyzer.clarify(previous, "서지아", ["recipient"])).toMatchObject({ recipientName: "서지아" });
  });

  it("leaves a labeled non-answer pending and still accepts confirmed names and addresses", async () => {
    const previous = await analyzer.analyze("회의 안건 초안을 검토해 주세요.");
    for (const answer of ["수신자는 모릅니다.", "받는 사람은 아직 모르겠어요."]) {
      expect(await analyzer.clarify(previous, answer, ["recipient"])).toMatchObject({
        recipientName: null, spokenEmail: null, request: previous.request,
      });
    }
    expect(await analyzer.clarify(previous, "수신자는 서지아입니다.", ["recipient"])).toMatchObject({
      recipientName: "서지아", spokenEmail: null,
    });
    expect(await analyzer.clarify(previous, "수신자: 홍길동(hong@example.org)", ["recipient"])).toMatchObject({
      recipientName: "홍길동", spokenEmail: "hong@example.org",
    });
  });

  it("uses the explicitly named recipient 미정 only when a valid address is linked to the name", async () => {
    const previous = await analyzer.analyze("회의 안건 초안을 검토해 주세요.");
    expect(await analyzer.clarify(previous, "수신자는 미정(park@example.org)입니다.", ["recipient"])).toMatchObject({
      recipientName: "미정", spokenEmail: "park@example.org", request: previous.request,
    });
    for (const answer of [
      "수신자는 미정입니다. 참고 메일은 park@example.org입니다.",
      "수신자는 모릅니다. 참고 메일은 park@example.org입니다.",
      "수신자는 미정(park@example)입니다.",
    ]) {
      expect(await analyzer.clarify(previous, answer, ["recipient"])).toMatchObject({
        recipientName: null, spokenEmail: null, request: previous.request,
      });
    }
  });

  it("leaves alternatives unresolved and rejects impossible due dates", async () => {
    const alternative = await analyzer.analyze("서지아 또는 김민수에게 회의 안건을 검토해 달라고 해 주세요.");
    expect(alternative).toMatchObject({ recipientName: null, uncertainFields: ["recipient"] });
    const corrected = await analyzer.clarify(alternative, "서지아", ["recipient"]);
    expect(corrected.request).toMatch(/^회의 안건/u);
    const date = await analyzer.analyze("서지아에게 2026-02-30까지 회의 안건을 검토해 주세요.");
    expect(date).toMatchObject({ dueDate: null, uncertainFields: ["dueDate"] });
    const competing = await analyzer.analyze("서지아 님께 2026-12-09 또는 2026-12-11까지 회의 안건을 검토해 주세요.");
    expect(competing).toMatchObject({ dueDate: null, uncertainFields: ["dueDate"] });
    const confirmed = await analyzer.clarify(competing, "2026-12-10", ["dueDate"]);
    expect(confirmed.request).toMatch(/^회의 안건/u);
  });
});
