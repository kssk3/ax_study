import { MEMO_MAX_LENGTH } from "./VoiceMail.js";

/** Item-by-item memo entry. Required: recipient name and request; email when the contact is new. */
export interface MemoFields {
  recipientName: string;
  recipientEmail: string;
  request: string;
  /** `YYYY-MM-DD` from a date input, or empty. */
  dueDate: string;
}

export type MemoField = keyof MemoFields;

export type ComposeResult =
  | { ok: true; text: string }
  | { ok: false; errors: Partial<Record<MemoField, string>> };

const EMAIL = /^[^\s()@]+@[\w.-]+\.[a-z]{2,}$/iu;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;

/** Shown above the form and the free-text box so users know what the mail needs. */
export const MEMO_GUIDE = {
  required: ["받는 사람 이름", "요청 내용 (예: 자료를 공유해 주세요, 검토 후 회신해 주세요)"],
  conditional: ["받는 사람 이메일: 주소록에 없는 사람에게 처음 보낼 때 필수"],
  optional: ["마감일: '까지'로 끝나는 기한일 때만 마감으로 저장"],
} as const;

/**
 * Builds one sentence the backend extracts reliably:
 * `이름(이메일) 님께 2026년 12월 9일까지 요청`.
 */
export function composeMemo(fields: MemoFields): ComposeResult {
  const name = fields.recipientName.trim().replace(/\s*님$/u, "");
  const email = fields.recipientEmail.trim();
  const request = fields.request.trim().replace(/\s+/gu, " ");
  const due = fields.dueDate.trim();
  const errors: Partial<Record<MemoField, string>> = {};

  if (name === "") errors.recipientName = "받는 사람 이름을 입력하세요.";
  else if (/[()@]/u.test(name)) errors.recipientName = "이름에는 괄호나 @를 넣지 말고, 이메일은 아래 칸에 입력하세요.";
  if (email !== "" && !EMAIL.test(email)) errors.recipientEmail = "이메일 형식을 확인하세요. 예: name@example.com";
  if (request === "") errors.request = "요청 내용을 입력하세요.";
  let dueText = "";
  if (due !== "") {
    const m = due.match(DATE);
    const valid = m && new Date(`${due}T00:00:00Z`).toISOString().slice(0, 10) === due;
    if (!m || !valid) errors.dueDate = "마감일을 날짜 선택기로 고르세요.";
    else dueText = `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일까지 `;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const text = `${name}${email ? `(${email})` : ""} 님께 ${dueText}${request}`;
  if (text.length > MEMO_MAX_LENGTH) return { ok: false, errors: { request: `요청 내용이 너무 깁니다. ${MEMO_MAX_LENGTH}자 이하로 줄이세요.` } };
  return { ok: true, text };
}
