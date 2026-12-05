import type { TextAnalyzer } from "../../../application/ports.js";
import { EmailAddress } from "../../../domain/EmailAddress.js";
import type { ClarificationField, MemoExtraction } from "../../../domain/VoiceMailRun.js";
import { explicitKoreanDenial, koreanDenialSuffix } from "../KoreanMemoDenial.js";
import { readCasualMeeting } from "./CasualMeetingMemo.js";

const genericMailRequest = /^(?:(?:정중하게|정중히)\s+)?(?:부탁(?:해|하는|한다는|한다고)?\s*(?:달라는\s*)?)?(?:이메일|메일)(?:을|를)?\s*(?:써|작성해|보내|보내\s*달라고)\s*(?:주|주세요|줘|줘요|주세요\s*)?[.!?]*$/u;
const recipientPattern = /(?<![가-힣])([가-힣]{2,5}?)(?:\s*\(\s*([^\s()@]+@[\w.-]+\.[a-z]+)\s*\))?(?:\s*(?:팀장님|과장님|대표님|님))?\s*(?:님께|에게|께)(?![가-힣])/giu;
const meetingRecipientPattern = /(?<![가-힣])([가-힣]{2,5}?)(?:\s*\(\s*([^()\r\n]+?)\s*\))?(?:\s*(?:팀장님|과장님|대표님|님))?\s*(?:님께|에게|한테|께)(?![가-힣])/giu;
const meetingAddressWithoutParticle = /^([가-힣]{2,5})\s*\(\s*([^()\r\n]+?)\s*\)\s+(?=\S)/u;
const emailOnlyReply = /^(?:(?:이메일|메일)(?:\s*주소)?(?:은|는|이|가|\s*:)\s*)?([^\s()@]+@[\w.-]+\.[a-z]+)(?:\s*(?:입니다|이에요|예요))?\.?$/iu;
const recipientLabel = new RegExp(
  /^(?:수신자|받는\s*사람)(?:은|는|이|가|\s*:)?\s*([가-힣]{2,5}?)(?:\s*\(\s*([^\s()@]+@[\w.-]+\.[a-z]+)\s*\))?(?:\s*님)?/.source +
    `(?=입니다|이에요|예요|\\s|$|[.,]|${koreanDenialSuffix.source})`,
  "iu",
);
const recipientLabelClause = /(?<=^|[.!?\r\n])[\t ]*(?:수신자|받는[\t ]*사람)(?:은|는|이|가|[\t ]*:)[\t ]*(?<value>[^\r\n]*?)(?:[.!?](?=\s|$)|(?=[\r\n]|$))/gu;
const recipientLabelValue = /^(?:\([\t ]*(?<wrapped>[가-힣]{2,5})[\t ]*\)|(?<name>[가-힣]{2,5}?)(?:[\t ]*\([\t ]*(?<email>[^\s()@]+@[\w.-]+\.[a-z]+)[\t ]*\))?)(?:[\t ]*님)?(?:[\t ]*(?:입니다|이에요|예요))?$/iu;
const postponeRequest = /^(?:회의|미팅|일정)(?:을|를)?\s*(?:미뤄|미루어)\s*(?:주세요|주십시오|줘요|줘)[.!]*$/u;
const plainRecipientDenial = /^(?:\(\s*(?<wrapped>[가-힣]{2,5})\s*\)|(?<name>[가-힣]{2,5}?))(?:\s*님)?\s*(?:은|는|이|가)\s*(?:아닙니다|아니에요|아니예요|아니다|아니야|아니라고요)[.!]*$/u;
const memoClauseBoundary = /(?<=[.!?])\s+|\r?\n/u;
const datePattern = /(?<!\d)(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일)(?!\d)/gu;
const unresolvedDatePattern = /(?:(?:(?:이번|다음)\s*주\s*)?(?:월|화|수|목|금|토|일)요일|(?:이번|다음)\s*주|이번\s*달|이달\s*말|오늘|내일|모레|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*일)/gu;
const deadlineLabel = /(?:기한|마감일)(?:은|는|이|가|\s*:)\s*$/u;

type Recipient = { name: string | null; email: string | null; uncertain: boolean };

export class DemoTextAnalyzer implements TextAnalyzer {
  constructor(private readonly now: () => Date = () => new Date()) {}

  async analyze(text: string): Promise<MemoExtraction> {
    return extract(text, [], this.now());
  }

  async clarify(
    previous: MemoExtraction, text: string, missing: readonly ClarificationField[],
  ): Promise<MemoExtraction> {
    const correction = extract(text, missing, this.now());
    const confirmedEmail = previous.meetingIntent && previous.recipientName && missing.includes("recipient")
      ? linkedEmailFrom(text.trim().match(emailOnlyReply)?.[1]) : null;
    const repeatsNameWithoutAddress = previous.meetingIntent && previous.spokenEmail &&
      correction.recipientName === previous.recipientName && !correction.spokenEmail && !confirmedEmail;
    const updateRecipient = missing.includes("recipient") && !repeatsNameWithoutAddress &&
      (correction.recipientName !== null || confirmedEmail !== null);
    const updateRequest = missing.includes("request") && correction.request !== null &&
      (!previous.scheduleQuestion || correction.meetingIntent);
    const updateDate = missing.includes("dueDate") && correction.dueDate !== null;
    const resolved = new Set<ClarificationField>();
    if (updateRecipient) resolved.add("recipient");
    if (updateRequest) resolved.add("request");
    if (updateDate) resolved.add("dueDate");
    const updated: MemoExtraction = {
      ...previous,
      recipientName: updateRecipient ? correction.recipientName ?? previous.recipientName : previous.recipientName,
      spokenEmail: updateRecipient ? confirmedEmail ?? correction.spokenEmail : previous.spokenEmail,
      request: updateRequest ? correction.request : previous.request,
      dueDate: updateDate ? correction.dueDate : previous.dueDate,
      uncertainFields: (previous.uncertainFields ?? []).filter((field) => !resolved.has(field)),
    };
    if (updateRequest) {
      updated.subject = correction.subject;
      if (correction.meetingIntent) updated.meetingIntent = true;
      delete updated.scheduleQuestion;
    }
    return withDraft(updated);
  }
}

function extract(source: string, answerFields: readonly ClarificationField[], now: Date): MemoExtraction {
  const allowBareName = answerFields.includes("recipient");
  const allowBareDate = answerFields.includes("dueDate");
  const candidate = /만(?:나|날)/u.test(source) ? readRecipient(source, allowBareName, true) : null;
  const candidateDeadline = candidate && readDeadline(candidate.rest, allowBareDate);
  const meeting = candidateDeadline && readCasualMeeting(candidateDeadline.task, now);
  const { recipient, rest } = meeting && candidate ? candidate : readRecipient(source, allowBareName);
  const { dueDate, uncertain, task } = meeting && candidateDeadline ? candidateDeadline : readDeadline(rest, allowBareDate);
  const uncertainFields: ClarificationField[] = [];
  if (recipient.uncertain) uncertainFields.push("recipient");
  if (uncertain) uncertainFields.push("dueDate");
  if (meeting?.request === null) uncertainFields.push("request");
  return withDraft({
    transcript: source,
    recipientName: recipient.name,
    spokenEmail: recipient.email,
    request: meeting ? meeting.request : readRequest(task),
    dueDate,
    subject: meeting && "subject" in meeting ? meeting.subject : "",
    body: "",
    uncertainFields,
    ...(meeting && { meetingIntent: true }),
    ...(meeting && "question" in meeting && { scheduleQuestion: meeting.question }),
  });
}

function readRecipient(source: string, allowBareName: boolean, meetingAddressing = false): { recipient: Recipient; rest: string } {
  const labels = [...source.matchAll(recipientLabelClause)].filter((clause) => clause.index > 0);
  const label = labels[0];
  if (!label) return readLegacyRecipient(source, allowBareName, meetingAddressing);

  const labeled = label[0].endsWith("?") ? undefined : label.groups?.value?.trim().match(recipientLabelValue)?.groups;
  const name = labeled?.wrapped ?? labeled?.name;
  const email = linkedEmailFrom(labeled?.email);
  const denials = name ? readAdjacentRecipientDenials(source, label, name) : [];
  const labelRanges = labels.map((clause) => ({ start: clause.index, end: clause.index + clause[0].length }));
  let withoutLabels = source;
  for (const { start, end } of [...labelRanges, ...denials].toSorted((a, b) => b.start - a.start)) {
    withoutLabels = withoutLabels.slice(0, start) + withoutLabels.slice(end);
  }
  const legacy = readLegacyRecipient(withoutLabels, false, meetingAddressing);
  const prior = legacy.recipient;
  const conflict = (prior.name !== null && prior.name !== name) ||
    (email !== null && prior.email !== null && email !== prior.email);

  const uncertain = labels.length > 1 || denials.length > 0 || prior.uncertain ||
    conflict || !name || isLabeledNonAnswer(name, email);
  return {
    recipient: uncertain ? { name: null, email: null, uncertain: true } : { name, email: email ?? prior.email, uncertain: false },
    rest: legacy.rest,
  };
}

function readAdjacentRecipientDenials(source: string, label: RegExpExecArray, name: string) {
  const before = source.slice(0, label.index).trimEnd();
  const after = source.slice(label.index + label[0].length).trimStart();
  const preceding = before.split(memoClauseBoundary).at(-1) ?? "";
  const following = after.split(memoClauseBoundary)[0] ?? "";
  const declinesName = (clause: string) => {
    const denied = clause.trim().match(plainRecipientDenial)?.groups;
    return (denied?.wrapped ?? denied?.name) === name;
  };
  const denials = [];
  if (declinesName(preceding)) {
    denials.push({ start: before.length - preceding.length, end: before.length });
  }
  if (declinesName(following)) {
    const start = source.length - after.length;
    denials.push({ start, end: start + following.length });
  }
  return denials;
}

function readLegacyRecipient(source: string, allowBareName: boolean, meetingAddressing: boolean): { recipient: Recipient; rest: string } {
  const explicit = [...source.matchAll(meetingAddressing ? meetingRecipientPattern : recipientPattern)];
  const labeled = source.match(recipientLabel);
  const bare = allowBareName
    ? source.trim().match(/^(서지아)(?:\s*님)?(?:입니다|이에요|예요)?\.?$/u)
    : null;
  const addressed = explicit[0] ?? (meetingAddressing ? source.match(meetingAddressWithoutParticle) : null);
  const match = labeled ?? addressed ?? bare;
  const alternativeBefore = addressed && source.slice(0, addressed.index).match(meetingAddressing
    ? /[가-힣]{2,5}\s*(?:또는|혹은|아니면|아니라|아니고|말고|및|와|과|,|\/)\s*$/u
    : /[가-힣]{2,5}\s*(?:또는|혹은|아니면|및|와|과|,|\/)\s*$/u)?.[0];
  const alternativeAfter = labeled && source.slice(labeled[0].length).match(
    /^\s*(?:또는|혹은|아니면|및|와|과|,|\/)\s*[가-힣]{2,5}(?:\s*님)?/u,
  )?.[0];
  const denial = labeled && source.slice(labeled[0].length).match(explicitKoreanDenial)?.[0];
  const differentNames = labeled && addressed && labeled[1] !== addressed[1];
  const candidate = match?.[1] ?? null;
  const address = match?.[2] ?? (meetingAddressing ? addressed?.[2] : undefined);
  const linkedEmail = linkedEmailFrom(address);
  const nonAnswer = labeled && candidate && isLabeledNonAnswer(candidate, linkedEmail);
  const differentAddresses = meetingAddressing && labeled?.[2] && addressed?.[2] &&
    labeled[2].trim().toLowerCase() !== addressed[2].trim().toLowerCase();
  const uncertain = Boolean(explicit.length > 1 || alternativeBefore || alternativeAfter || denial ||
    differentNames || differentAddresses || nonAnswer);
  const name = uncertain ? null : candidate;
  const email = name ? linkedEmail ?? (meetingAddressing ? address?.trim() || null : null) : null;
  const start = match?.index ?? 0;
  const preceding = match === addressed ? alternativeBefore?.length ?? 0 : 0;
  let following = match === labeled ? (denial ?? alternativeAfter)?.length ?? 0 : 0;
  if (labeled && alternativeAfter?.trimStart().startsWith(",")) {
    // Keep the known request in a comma-only opening, but leave the name ambiguous.
    const comma = source.slice(labeled[0].length).match(/^\s*,\s*/u)?.[0];
    const request = comma && source.slice(labeled[0].length + comma.length);
    const competingName = /^(?:또는|혹은|아니면|아니라|아니고|아닙|아닌|및|(?:그리고\s+)?\(?[가-힣]{2,5}\)?(?:\s*님)?\s*(?:입니다|이에요|예요|,))/u;
    if (comma && request && !competingName.test(request) && readRequest(request)) following = comma.length;
  }
  const rest = match ? source.slice(0, start - preceding) + source.slice(start + match[0].length + following) : source;
  return {
    recipient: { name, email, uncertain },
    rest: rest.replace(/^\s*(?:입니다|이에요|예요)[.\s]*/u, ""),
  };
}

function linkedEmailFrom(address: string | undefined): string | null {
  return address && EmailAddress.isValid(address) ? EmailAddress.create(address).value : null;
}

function isLabeledNonAnswer(name: string, email: string | null): boolean {
  return /^(?:아직|불명|모르|모릅|모른|모름|몰라|없어|없습)/u.test(name) ||
    (name.startsWith("미정") && email === null);
}

function readDeadline(source: string, allowBareDate: boolean) {
  const absolute = [...source.matchAll(datePattern)];
  const relative = [...source.matchAll(unresolvedDatePattern)].filter((local) => !absolute.some(
    (full) => full.index <= local.index && local.index + local[0].length <= full.index + full[0].length,
  ));
  const mentions = [...absolute, ...relative].toSorted((a, b) => a.index - b.index);
  const deadlines = mentions.flatMap((match, index) => {
    const start = match.index;
    const end = start + match[0].length;
    const prefix = source.slice(0, start).match(deadlineLabel)?.[0];
    const suffix = source.slice(end).match(/^\s*까지/u)?.[0];
    const deadlineEnd = end + (suffix?.length ?? 0);
    const denial = source.slice(deadlineEnd).match(explicitKoreanDenial)?.[0];
    const next = mentions[index + 1];
    const deniedDeadlineAlternative = denial && next &&
      /^[\t ]*,?[\t ]*$/u.test(source.slice(deadlineEnd + denial.length, next.index)) &&
      /^\s*까지/u.test(source.slice(next.index + next[0].length));
    const bareAnswer = allowBareDate && source.slice(0, start).trim() === "" &&
      /^(?:입니다|이에요|예요)?[.\s]*$/u.test(source.slice(end));
    if (!prefix && !suffix && !bareAnswer && !deniedDeadlineAlternative) return [];
    const previous = mentions[index - 1];
    const connector = previous && source.slice(previous.index + previous[0].length, start);
    const alternative = previous && connector && /^\s*(?:까지\s*)?(?:또는|혹은|아니면|과|와|~|\/)\s*$/u.test(connector);
    return [{
      start: alternative ? previous.index : start - (prefix?.length ?? 0),
      end: deadlineEnd + (denial?.length ?? 0),
      date: alternative || denial ? null : calendarDate(match),
    }];
  });

  let task = "";
  let cursor = 0;
  for (const part of deadlines.toSorted((a, b) => a.start - b.start)) {
    if (part.start > cursor) task += source.slice(cursor, part.start);
    cursor = Math.max(cursor, part.end);
  }
  task += source.slice(cursor);
  const distinct = [...new Set(deadlines.map(({ date }) => date))];
  const unclearLabel = /(?:기한|마감일)(?:은|는|이|가|\s*:)\s*(?:미정|불명확|모름|모르겠)/u.test(source);
  const uncertain = unclearLabel || distinct.length > 1 || distinct.includes(null);
  return { dueDate: uncertain ? null : (distinct[0] ?? null), uncertain, task };
}

function calendarDate(match: RegExpMatchArray): string | null {
  const [, isoYear, isoMonth, isoDay, localYear, localMonth, localDay] = match;
  const year = isoYear ?? localYear;
  const month = (isoMonth ?? localMonth)?.padStart(2, "0");
  const day = (isoDay ?? localDay)?.padStart(2, "0");
  if (!year || !month || !day) return null;
  const date = `${year}-${month}-${day}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ? null : date;
}

function readRequest(source: string): string | null {
  const task = source.replace(/^[\s:,.()]+/u, "").trim();
  const clauses = task.split(memoClauseBoundary).map((clause) => clause.trim());
  const request = clauses.filter((clause) => clause && !genericMailRequest.test(clause)).join(" ");
  const withoutMailWrapper = request.replace(
    /\s+(?:달라고|한다고|해\s*달라고)\s*(?:정중히\s*)?(?:메일|이메일)(?:을|를)?\s*(?:보내|써|연락해)\s*(?:주세요|줘요|줘)?[.!?]*$/u,
    "",
  );
  const knownAction = /(?:검토|회신|답변|공유|확인|정리|작성|수정|준비|제출|참석|연락|전달|제공|발송|검증|승인|점검)/u
    .test(withoutMailWrapper);
  return knownAction || postponeRequest.test(withoutMailWrapper) ? withoutMailWrapper : null;
}

function withDraft(extraction: MemoExtraction): MemoExtraction {
  const { request, dueDate } = extraction;
  if (!request) return { ...extraction, subject: "", body: "" };
  if (extraction.meetingIntent) {
    return {
      ...extraction,
      body: `안녕하세요.\n${request}${dueDate ? `\n회신 기한: ${dueDate}` : ""}\n감사합니다.`,
    };
  }
  const task = request.replace(/[.!?]+$/u, "");
  const subject = task.replace(/\s*(?:해\s*달라고|해\s*주세요|부탁드립니다|부탁해\s*주세요)$/u, "");
  return {
    ...extraction,
    subject: `${subject.slice(0, 72)} 요청`,
    body: `안녕하세요.\n${dueDate ? `${dueDate}까지 ` : ""}${task}.\n감사합니다.`,
  };
}
