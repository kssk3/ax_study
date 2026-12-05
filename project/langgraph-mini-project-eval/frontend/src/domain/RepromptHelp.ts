import type { VoiceMailResult } from "./VoiceMail.js";

/** One missing or unclear item with the reason and what to type instead. */
export interface HelpItem {
  field: string;
  label: string;
  problem: string;
  howTo: string;
}

export interface RepromptHelp {
  /** What the app understood so far; `null` values were not recognised. */
  understood: { label: string; value: string | null }[];
  items: HelpItem[];
  /** A ready-to-edit answer built from the user's own words, or null. */
  suggestion: string | null;
  /** Part of the suggestion the user must replace (e.g. a placeholder domain). */
  placeholder: string | null;
}

const EMAIL = /[^\s()@]+@[\w.-]+\.[a-z]{2,}/iu;
const DOMAIN_PLACEHOLDER = "회사도메인.com";
const NAME_BEFORE_MARKER = /([가-힣]{2,5})\s*(?:\(|님|에게|께)/u;
const LATIN_NAME = /(?:^|\s)([A-Za-z][A-Za-z .'-]{1,30}?)\s*(?:\(|님|에게|께)/u;
const PAREN_NOT_EMAIL = /\(\s*([^()@\s]+)\s*\)/u;
const COMMAND_VERB = /(?:을|를)?\s*(?:메일로?\s*)?(?:보내|전해|전달해|알려|써|작성해)\s*(?:줘|줘요|주세요|주라|달라고)?[.!?\s]*$/u;
const WORK_VERB = /(?:검토|회신|답변|공유|확인|정리|작성|수정|준비|제출|참석|연락|전달|제공|발송|검증|승인|점검)/u;
const RECIPIENT_PROBLEMS = new Map([
  ["recipient_unknown", "받는 사람을 주소록에서 찾지 못했습니다."],
  ["recipient_email_invalid", "입력한 이메일 주소의 형식이 올바르지 않습니다."],
  ["recipient_conflict", "입력한 이메일 주소가 주소록에 저장된 주소와 다릅니다."],
  ["recipient_ambiguous", "주소록에 같은 이름의 연락처가 여러 개 있습니다."],
]);

/** Builds the guidance shown on a `needs_input` card from its missing fields and transcript. */
export function explainReprompt(result: VoiceMailResult): RepromptHelp {
  const transcript = (result.transcript ?? "").trim();
  const missing = new Set(result.reprompt?.missing ?? []);
  const items: HelpItem[] = [];
  const asksForMeetingSchedule = result.reprompt?.question.includes("만나는 날짜와 시간을 확인해 주세요.") ?? false;
  const meeting = asksForMeetingSchedule || result.subject === "만남 시간 문의" || result.subject === "만남 일정 제안";
  const recipientProblem = RECIPIENT_PROBLEMS.get(result.stopReason ?? "");

  const knownName = result.recipientName ?? transcript.match(NAME_BEFORE_MARKER)?.[1] ?? null;
  const knownEmail = result.recipientEmail ?? transcript.match(EMAIL)?.[0] ?? null;
  const partial = transcript.match(PAREN_NOT_EMAIL)?.[1] ?? null;
  const latin = transcript.match(LATIN_NAME)?.[1]?.trim() ?? null;

  if (result.stopReason === "unclear_input" && result.inputKind !== "text") {
    items.push({
      field: "audio",
      label: "음성",
      problem: "잡음 등으로 음성을 정확히 알아듣지 못했습니다.",
      howTo: "받는 사람과 용건을 아래 답변란에 글로 적어 주세요.",
    });
  }

  let emailForSuggestion = knownEmail;
  let placeholder: string | null = null;
  if (missing.has("recipient") && (recipientProblem || meeting)) {
    items.push({
      field: "recipient",
      label: "받는 사람",
      problem: recipientProblem ?? "누구에게 약속 메일을 보낼지 확인이 필요합니다.",
      howTo: recipientProblem && result.recipientName
        ? "받는 사람의 정확한 이메일 주소만 적어 주세요."
        : "받는 사람 이름을 적어 주세요. 주소록에 없으면 이메일 주소도 함께 적어 주세요.",
    });
  } else if (missing.has("recipient")) {
    let problem = "누구에게 보낼지 찾지 못했습니다.";
    if (partial && !knownEmail) {
      problem = `괄호 안 '${partial}'는 이메일 주소가 아닙니다. @와 도메인까지 있어야 받는 사람으로 인식합니다.`;
      emailForSuggestion = `${partial}@${DOMAIN_PLACEHOLDER}`;
      placeholder = DOMAIN_PLACEHOLDER;
    } else if (latin && !knownName) {
      problem = `영문 이름 '${latin}'은 아직 인식하지 못합니다. 한글 이름으로 적어 주세요.`;
    } else if (knownName && !knownEmail) {
      problem = `'${knownName}'님을 주소록에서 찾지 못했거나 이름과 주소가 연결되지 않았습니다.`;
    }
    items.push({
      field: "recipient",
      label: "받는 사람",
      problem,
      howTo: "'받는 사람은 이름(이메일)입니다' 형식으로 적어 주세요. 주소록에 없는 사람은 이메일 전체 주소가 필요합니다.",
    });
  }

  let requestForSuggestion: string | null = null;
  if (missing.has("request") && asksForMeetingSchedule) {
    items.push({
      field: "request",
      label: "만나는 날짜와 시간",
      problem: "약속 일정을 확인해야 합니다.",
      howTo: "'내일 오후 3시에 만나자'처럼 만나는 날짜와 시간을 적어 주세요.",
    });
  } else if (missing.has("request")) {
    const commandOnly = COMMAND_VERB.test(transcript) && !WORK_VERB.test(transcript);
    items.push({
      field: "request",
      label: "용건",
      problem: commandOnly
        ? "'보내 줘'·'알려 줘'는 앱에 대한 지시라 메일 내용이 되지 않습니다. 받는 사람에게 바라는 일이 없습니다."
        : "받는 사람에게 무엇을 해 달라는지 찾지 못했습니다.",
      howTo: "상대에게 바라는 일을 '~해 주세요'로 적어 주세요. 예: 공유해 주세요, 검토 후 회신해 주세요, 확인해 주세요.",
    });
    const topic = topicOf(transcript, knownName);
    // Keep the direction of "send X": the sender delivers X and asks the recipient to check it.
    requestForSuggestion = topic ? `${topic}${objectParticle(topic)} 전달드리니 확인해 주세요.` : null;
  }

  if (missing.has("dueDate")) {
    items.push({
      field: "dueDate",
      label: "마감일",
      problem: "마감일이 여러 개이거나 정확한 날짜가 아닙니다.",
      howTo: "'마감일은 2026년 12월 9일까지입니다'처럼 연도를 넣어 하나만 적어 주세요. 마감이 없으면 '마감일 없음'이라고 적어 주세요.",
    });
  }

  const parts: string[] = [];
  if (missing.has("recipient") && knownName && !recipientProblem && !meeting) {
    parts.push(`받는 사람은 ${knownName}${emailForSuggestion ? `(${emailForSuggestion})` : ""}입니다.`);
  }
  if (requestForSuggestion) parts.push(requestForSuggestion);

  return {
    understood: [
      { label: "받는 사람", value: result.recipientName },
      { label: "이메일", value: result.recipientEmail },
      { label: "용건", value: result.subject ? result.subject : null },
      { label: "마감일", value: result.dueDate },
    ],
    items,
    suggestion: parts.length > 0 ? parts.join(" ") : null,
    placeholder: parts.length > 0 ? placeholder : null,
  };
}

/** The thing the mail is about: the transcript minus the recipient phrase and the "send it" command. */
function topicOf(transcript: string, name: string | null): string | null {
  let rest = transcript;
  if (name) {
    const at = rest.indexOf(name);
    if (at >= 0) {
      const after = rest.slice(at + name.length).replace(/^\s*(?:\([^)]*\))?\s*(?:님께|님에게|에게|께|님)?\s*/u, "");
      rest = rest.slice(0, at) + after;
    }
  }
  rest = rest
    .replace(COMMAND_VERB, "")
    .replace(/(\d{4}-\d{1,2}-\d{1,2})\s*일/gu, "$1")
    .replace(/^[\s,.:]+|[\s,.:]+$/gu, "")
    .replace(/\s+/gu, " ");
  return rest.length >= 2 && rest.length <= 120 ? rest : null;
}

/** 을/를 by whether the last Hangul syllable has a final consonant. */
function objectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "을(를)";
  return code % 28 === 0 ? "를" : "을";
}
