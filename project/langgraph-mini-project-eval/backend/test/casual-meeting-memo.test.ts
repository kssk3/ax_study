import { describe, expect, it } from "vitest";
import { DemoTextAnalyzer } from "../src/adapters/outbound/fake/DemoTextAnalyzer.js";

const at = (time: string) => new DemoTextAnalyzer(() => new Date(time));

describe("casual meeting text", () => {
  it("turns a casual ask into a question for the recipient without inventing a day or time", async () => {
    const memo = "김민지한테 몇시에 만나고 메일로 보내줘";
    const extraction = await at("2026-12-05T03:00:00Z").analyze(memo);
    expect(extraction).toMatchObject({
      transcript: memo, meetingIntent: true, recipientName: "김민지", spokenEmail: null,
      dueDate: null, request: "몇 시에 만날까요?", uncertainFields: [],
    });
    expect(extraction.body).toContain("몇 시에 만날까요?");
  });

  it.each([
    ["서지아 님께 내일 몇시에 만날까?", "2026-12-07", "몇 시에 만날까요?"],
    ["서지아한테 오늘 오후 3시에 만나자고 메일로 보내줘", "2026-12-06", "오후 3시"],
    ["서지아한테 모레 오전 10시 15분에 만나자", "2026-12-08", "오전 10시 15분"],
  ])("interprets a meeting relative to the Seoul date even when UTC is on the previous day: %s", async (memo, date, time) => {
    const extraction = await at("2026-12-05T15:30:00Z").analyze(memo);
    expect(extraction).toMatchObject({ meetingIntent: true, recipientName: "서지아", dueDate: null, uncertainFields: [] });
    expect(extraction.body).toContain(date);
    expect(extraction.body).toContain(time);
  });

  it.each([
    ["서지아한테 오후 3시에 만나자", "2026-12-05T05:59:00Z", "2026-12-05"],
    ["서지아한테 오후 3시에 만나자", "2026-12-05T06:00:01Z", "2026-12-06"],
    ["서지아한테 15:30에 만나자", "2026-12-05T07:00:00Z", "2026-12-06"],
    ["서지아한테 2026-12-06일 16시에 만나자", "2026-12-05T07:00:00Z", "2026-12-06"],
  ])("writes the explicit or next upcoming date into a clearly specified meeting: %s", async (memo, time, date) => {
    const extraction = await at(time).analyze(memo);
    expect(extraction).toMatchObject({ meetingIntent: true, dueDate: null, uncertainFields: [] });
    expect(extraction.body).toContain(date);
  });

  it.each([
    "서지아한테 3시에 만나자",
    "서지아한테 오늘 오후 1시에 만나자",
    "서지아한테 내일 오후 15시에 만나자",
    "서지아한테 내일 25:00에 만나자",
    "서지아한테 2027-02-30 오후 3시에 만나자",
    "서지아한테 내일 또는 모레 오후 3시에 만나자",
    "서지아한테 내일 오후 3시에 만나지 말자고 메일로 보내줘",
    "서지아한테 내일 오후 3시 말고 오후 4시에 만나자",
  ])("asks for a clear schedule when the meeting is ambiguous or impossible: %s", async (memo) => {
    const extraction = await at("2026-12-05T06:30:00Z").analyze(memo);
    expect(extraction).toMatchObject({ meetingIntent: true, request: null, dueDate: null, body: "" });
    expect(extraction.scheduleQuestion).toBeTruthy();
    expect(extraction.uncertainFields).toContain("request");
  });

  it("keeps a separate stated reply deadline distinct from the meeting date", async () => {
    const extraction = await at("2026-12-05T06:30:00Z")
      .analyze("서지아한테 2026-12-05까지 내일 오후 3시에 만나자고 메일로 보내줘");
    expect(extraction).toMatchObject({ dueDate: "2026-12-05", meetingIntent: true });
    expect(extraction.body).toContain("2026-12-06");
    expect(extraction.body).toContain("회신 기한: 2026-12-05");
  });

  it("does not discard an invalid explicit address and preserves the resolved schedule on an email-only correction", async () => {
    let now = "2026-12-05T06:30:00Z";
    const analyzer = new DemoTextAnalyzer(() => new Date(now));
    const extraction = await analyzer.analyze("김민지(minji@example)한테 내일 오후 3시에 만나자고 메일 보내줘");
    expect(extraction).toMatchObject({
      meetingIntent: true, recipientName: "김민지", spokenEmail: "minji@example",
    });
    now = "2026-12-06T06:30:00Z";
    expect(await analyzer.clarify(extraction, "minji@example.org", ["recipient"])).toMatchObject({
      recipientName: "김민지", spokenEmail: "minji@example.org", request: extraction.request, body: extraction.body,
    });
    expect(extraction.body).toContain("2026-12-06");
    expect(extraction.body).not.toContain("minji@example");
  });

  it("requires an explicit address correction when the reply only repeats the existing name", async () => {
    const analyzer = at("2026-12-05T06:30:00Z");
    const extraction = await analyzer.analyze("김민지(minji@example) 2026-12-06일에 오후 3시에 만날까?");
    expect(extraction).toMatchObject({
      recipientName: "김민지", spokenEmail: "minji@example", request: "2026-12-06 오후 3시에 만날까요?",
    });
    const previous = { ...extraction, uncertainFields: ["recipient" as const] };
    const confirmedName = await analyzer.clarify(previous,
      "받는 사람은 김민지입니다.", ["recipient"]);
    expect(confirmedName).toMatchObject({ spokenEmail: "minji@example", uncertainFields: ["recipient"] });
  });

  it("can replace the missing request with an unambiguous full meeting sentence", async () => {
    const analyzer = at("2026-12-05T06:30:00Z");
    const original = await analyzer.analyze("서지아한테 내일 3시에 만나자");
    const corrected = await analyzer.clarify(original, "내일 오후 3시에 만나자", ["request"]);
    expect(corrected).toMatchObject({ recipientName: "서지아", meetingIntent: true, uncertainFields: [] });
    expect(corrected.body).toContain("2026-12-06");
  });
});
