const seoulClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const dayMilliseconds = 24 * 60 * 60 * 1000;
const meetingEnding = /(?:만날까(?:요)?|만나(?:자(?:고)?|고|요|지\s*말자(?:고)?|지\s*마(?:세요)?))[.!?]*$/u;
const mailEnding = /\s*[,，]?\s*(?:이메일|메일)\s*(?:로|을)?\s*(?:보내|써|전달해)\s*(?:줘요|줘|주세요|주십시오)[.!?]*$/u;
const proposedMeeting = /\s*만(?:나(?:자(?:고)?|요)[.!]*|날까(?:요)?[.!?]*)$/u;
const openQuestion = /^몇\s*시(?:\s*에)?\s*만(?:날까(?:요)?|나(?:고|자(?:고)?|요))[.!?]*$/u;
const calendarPrefix = /^(?:(?<relative>오늘|내일|모레)(?:에|은)?|(?<iso>\d{4}-\d{1,2}-\d{1,2})일?에?|(?<year>\d{4})\s*년\s*(?<month>\d{1,2})\s*월\s*(?<day>\d{1,2})\s*일(?:에)?)\s*/u;
const koreanTime = /^(?:(오전|오후)\s*)?(\d{1,2})\s*시\s*(?:(\d{1,2})\s*분)?\s*(?:에)?$/u;
const clockTime = /^(\d{2}):(\d{2})\s*(?:에)?$/u;

type MeetingMemo = { request: string; subject: string } | { request: null; question: string };

function unresolvedMeeting(): MeetingMemo {
  return { request: null, question: "만나는 날짜와 시간을 확인해 주세요. 예: 내일 오후 3시에 만나자." };
}

export function readCasualMeeting(text: string, now: Date): MeetingMemo | null {
  const source = text.trim().replace(/^[\s:,.()]+/u, "").replace(mailEnding, "").trim();
  if (!meetingEnding.test(source)) return null;

  const { dayStart, elapsed } = localClock(now);
  const date = calendarPrefix.exec(source);
  const day = date ? meetingDay(date.groups!, dayStart) : null;
  if (date && (day === null || day < dayStart)) return unresolvedMeeting();

  const schedule = source.slice(date?.[0].length ?? 0);
  if (openQuestion.test(schedule)) {
    return { request: `${day === null ? "" : isoDay(day) + "에 "}몇 시에 만날까요?`, subject: "만남 시간 문의" };
  }

  if (!proposedMeeting.test(schedule)) return unresolvedMeeting();
  const time = readClock(schedule.replace(proposedMeeting, "").trim());
  if (time === null || (day === dayStart && time * 60_000 <= elapsed)) return unresolvedMeeting();

  const targetDay = day ?? dayStart + (time * 60_000 <= elapsed ? dayMilliseconds : 0);
  const hour = Math.floor(time / 60);
  const minutes = time % 60;
  const timeLabel = `${hour < 12 ? "오전" : "오후"} ${hour % 12 || 12}시${minutes === 0 ? "" : ` ${minutes}분`}`;
  return {
    request: `${isoDay(targetDay)} ${timeLabel}에 만날까요?`,
    subject: "만남 일정 제안",
  };
}

function localClock(now: Date): { dayStart: number; elapsed: number } {
  const parts = Object.fromEntries(seoulClock.formatToParts(now).map(({ type, value }) => [type, value]));
  const dayStart = Date.parse(`${parts.year}-${parts.month}-${parts.day}T00:00:00Z`);
  const elapsed = (Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second)) * 1000 + now.getMilliseconds();
  return { dayStart, elapsed };
}

const calendarOffsets: Record<string, number> = { 오늘: 0, 내일: 1, 모레: 2 };

function meetingDay(fields: Record<string, string | undefined>, dayStart: number): number | null {
  if (fields.relative) return dayStart + calendarOffsets[fields.relative]! * dayMilliseconds;
  const [year, month, day] = fields.iso?.split("-") ?? [fields.year, fields.month, fields.day];
  const formatted = `${year}-${month?.padStart(2, "0")}-${day?.padStart(2, "0")}`;
  const value = Date.parse(`${formatted}T00:00:00Z`);
  return Number.isFinite(value) && isoDay(value) === formatted ? value : null;
}

function isoDay(value: number): string {
  return new Date(value).toISOString().slice(0, 10);
}

function readClock(source: string): number | null {
  const korean = koreanTime.exec(source);
  const clock = korean ? null : clockTime.exec(source);
  if (!korean && !clock) return null;

  const period = korean?.[1];
  const hour = Number(korean?.[2] ?? clock?.[1]);
  const minute = Number(korean?.[3] ?? clock?.[2] ?? 0);
  if (minute >= 60 || hour >= 24) return null;
  if (period) {
    if (hour < 1 || hour > 12) return null;
    return (hour % 12 + (period === "오후" ? 12 : 0)) * 60 + minute;
  }
  if (korean && hour >= 1 && hour <= 12) return null;
  return hour * 60 + minute;
}
