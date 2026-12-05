import {
  VoiceMailRun, type ClarificationField, type InputKind, type MemoExtraction, type VoiceMailRunSnapshot,
} from "../domain/VoiceMailRun.js";
import type { UnresolvedReason } from "../domain/RecipientResolver.js";

export const maxClarificationAttempts = 2;
const fields = ["recipient", "request", "dueDate"] as const;
const labels = { recipient: "수신자 이름과 필요한 경우 이메일 주소", request: "메일의 용건", dueDate: "정확한 마감일" };
export type MeetingContactIssue = Exclude<UnresolvedReason, "recipient_missing">;
const contactQuestions: Record<MeetingContactIssue, string> = {
  recipient_unknown: "주소록에 없는 수신자입니다. 수신자의 전체 이메일 주소를 알려 주세요.",
  recipient_email_invalid: "입력한 이메일 주소 형식이 올바르지 않습니다. 전체 이메일 주소를 다시 알려 주세요.",
  recipient_conflict: "입력한 이메일과 주소록의 이메일이 다릅니다. 주소록에 등록된 이메일 주소를 확인해 알려 주세요.",
  recipient_ambiguous: "주소록에 같은 이름이 여러 명 있습니다. 해당 연락처의 전체 이메일 주소를 알려 주세요.",
};

export function missingFields(memo: MemoExtraction): ClarificationField[] {
  return fields.filter((field) => (memo.uncertainFields ?? []).includes(field) ||
    (field === "recipient" && !memo.recipientName?.trim()) ||
    (field === "request" && !memo.request?.trim()));
}

export function reconcileReanalysis(first: MemoExtraction, second: MemoExtraction): MemoExtraction {
  const unresolved = missingFields(first);
  const conflicts = fields.filter((field) => !unresolved.includes(field) &&
    hasValue(first, field) && hasValue(second, field) && !sameField(first, second, field));
  const confirmed = selectConfirmed(first, second, unresolved);
  return {
    ...confirmed,
    uncertainFields: fields.filter((field) => conflicts.includes(field) ||
      (confirmed.uncertainFields ?? []).includes(field) ||
      (second.uncertainFields ?? []).includes(field)),
  };
}

export function selectConfirmed(
  prior: MemoExtraction, candidate: MemoExtraction, requested: readonly ClarificationField[],
): MemoExtraction {
  const unclear = missingFields(candidate);
  const apply = (field: ClarificationField) => requested.includes(field) && !unclear.includes(field) && hasValue(candidate, field);
  const memo = {
    ...prior,
    recipientName: apply("recipient") ? candidate.recipientName : prior.recipientName,
    spokenEmail: apply("recipient") ? candidate.spokenEmail : prior.spokenEmail,
    request: apply("request") ? candidate.request : prior.request,
    dueDate: apply("dueDate") ? candidate.dueDate : prior.dueDate,
    uncertainFields: (prior.uncertainFields ?? []).filter((field) => !apply(field)),
  };
  if (apply("request")) {
    delete memo.scheduleQuestion;
    if (candidate.meetingIntent) memo.meetingIntent = true;
  }
  // A contact correction must carry the original, already grounded meeting draft forward.
  if (memo.meetingIntent && !apply("request") && !apply("dueDate") && prior.subject.trim() && prior.body.trim()) {
    return memo;
  }
  if (fields.every((field) => sameField(memo, candidate, field)) && candidate.subject.trim() && candidate.body.trim()) {
    return { ...memo, subject: candidate.subject, body: candidate.body };
  }
  if (fields.every((field) => sameField(memo, prior, field))) return memo;

  // Keep the draft grounded in the accepted fields if the adapter tried to
  // revise reliable fields alongside the requested correction.
  const request = memo.request?.trim() ?? "";
  return {
    ...memo,
    subject: request ? `${request.slice(0, 72)} 요청` : "",
    body: request ? `안녕하세요.\n${memo.dueDate ? `${memo.dueDate}까지 ` : ""}${request}\n감사합니다.` : "",
  };
}

export function clarificationResult(
  threadId: string, inputKind: InputKind, memo: MemoExtraction, answered: number,
  contactIssue: MeetingContactIssue | null = null,
): VoiceMailRunSnapshot {
  const run = VoiceMailRun.start(threadId, memo);
  const missing = missingFields(memo);
  if (answered >= maxClarificationAttempts) {
    run.stopAfterClarification();
  } else {
    const reason = contactIssue ?? (missing.some((field) => memo.uncertainFields?.includes(field)) ? "unclear_input"
      : missing.includes("recipient") ? "recipient_missing" : "request_missing");
    const specificQuestion = {
      recipient: contactIssue ? contactQuestions[contactIssue] : undefined,
      request: memo.meetingIntent ? memo.scheduleQuestion : undefined,
      dueDate: undefined,
    };
    const question = missing.some((field) => specificQuestion[field])
      ? missing.map((field) => specificQuestion[field] ?? `${labels[field]}을(를) 알려 주세요.`).join(" ")
      : `${missing.map((field) => labels[field]).join(", ")}을(를) 알려 주세요.`;
    run.askForClarification(reason, {
      questionId: `question-${answered + 1}`,
      question,
      missing,
      attempt: answered + 1,
      maxAttempts: maxClarificationAttempts,
    });
  }
  return { ...run.toSnapshot(), inputKind };
}

function hasValue(memo: MemoExtraction, field: ClarificationField): boolean {
  if (field === "recipient") return Boolean(memo.recipientName?.trim());
  return Boolean(memo[field]?.trim());
}

function sameField(first: MemoExtraction, second: MemoExtraction, field: ClarificationField): boolean {
  const normalize = (value: string | null) => value?.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase() || null;
  if (field === "recipient") return normalize(first.recipientName) === normalize(second.recipientName) &&
    normalize(first.spokenEmail) === normalize(second.spokenEmail);
  return normalize(first[field]) === normalize(second[field]);
}
