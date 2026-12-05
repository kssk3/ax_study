import { ApiError, type AudioRecorder, type Recording } from "../application/ports.js";
import { FieldErrors, type VoiceMailService } from "../application/VoiceMailService.js";
import { MEMO_GUIDE, type MemoField } from "../domain/MemoForm.js";
import { explainReprompt } from "../domain/RepromptHelp.js";
import { encodeWav, formatDuration, RECORDING_MAX_SECONDS, RECORDING_SAMPLE_RATE, resample } from "../domain/Wav.js";
import {
  MEMO_MAX_LENGTH,
  ResultView,
  type VoiceMailHistory,
  type VoiceMailResult,
} from "../domain/VoiceMail.js";

type Phase = "idle" | "loading" | "done" | "error";

/** Upload form input: live recording (default), WAV file, item form, or free text. */
export type InputMode = "record" | "audio" | "form" | "text";
const INPUT_MODES: readonly InputMode[] = ["record", "audio", "form", "text"];
const FORM_FIELDS: readonly MemoField[] = ["recipientName", "recipientEmail", "request", "dueDate"];

const ERROR_TITLES: Record<ApiError["kind"], string> = {
  invalid_input: "입력 오류",
  too_large: "파일 크기 초과",
  not_found: "기록 없음",
  conflict: "thread_id 충돌",
  rate_limited: "요청 한도 초과",
  unavailable: "모델 일시 사용 불가",
  server: "서버 오류",
  network: "연결 오류",
};

/** Transient model states: tell the user to retry later; the app never retries on its own. */
const RETRY_LATER = new Set<ApiError["kind"]>(["rate_limited", "unavailable"]);

/**
 * DOM controller. Builds its own markup inside `root` and renders only via
 * textContent, so server strings are never parsed as HTML.
 */
export class App {
  /**
   * The latest history intent (manual lookup or upload start) owns the history
   * input, status and panel. Every intent increments this; older work that
   * finishes later must not touch the history section.
   */
  private historySeq = 0;
  private outcome: VoiceMailResult | undefined;
  private displayedHistory: VoiceMailResult | undefined;
  private recording: Recording | null = null;
  private recordingStartedAt = 0;
  private recordTimer: ReturnType<typeof setInterval> | undefined;
  private previewUrl: string | null = null;
  private recorderState: "idle" | "starting" | "recording" | "stopping" = "idle";

  /** Settles once the backend audio mode is shown (banner, nothing, or a notice). */
  readonly ready: Promise<void>;

  private readonly el: {
    uploadForm: HTMLFormElement;
    threadInput: HTMLInputElement;
    fileInput: HTMLInputElement;
    audioField: HTMLElement;
    textField: HTMLElement;
    memoText: HTMLTextAreaElement;
    recordField: HTMLElement;
    recordToggle: HTMLButtonElement;
    recordTime: HTMLElement;
    recordStatus: HTMLElement;
    recordPreview: HTMLAudioElement;
    formField: HTMLElement;
    submit: HTMLButtonElement;
    modeNotice: HTMLElement;
    status: HTMLElement;
    result: HTMLElement;
    historyForm: HTMLFormElement;
    historyInput: HTMLInputElement;
    historyStatus: HTMLElement;
    history: HTMLElement;
  };

  constructor(
    private readonly root: HTMLElement,
    private readonly service: VoiceMailService,
    private readonly newThreadId: () => string = () => `vm-${Date.now().toString(36)}`,
    private readonly recorder: AudioRecorder | null = null,
  ) {
    root.replaceChildren(template(root.ownerDocument));
    const q = <T extends Element>(sel: string) => {
      const found = root.querySelector<T>(sel);
      if (!found) throw new Error(`Missing ${sel}`);
      return found;
    };
    this.el = {
      uploadForm: q("#upload-form"),
      threadInput: q("#thread-id"),
      fileInput: q("#audio"),
      audioField: q("#audio-field"),
      textField: q("#text-field"),
      memoText: q("#memo-text"),
      recordField: q("#record-field"),
      recordToggle: q("#record-toggle"),
      recordTime: q("#record-time"),
      recordStatus: q("#record-status"),
      recordPreview: q("#record-preview"),
      formField: q("#form-field"),
      submit: q("#submit"),
      modeNotice: q("#mode-notice"),
      status: q("#status"),
      result: q("#result"),
      historyForm: q("#history-form"),
      historyInput: q("#history-thread-id"),
      historyStatus: q("#history-status"),
      history: q("#history"),
    };
    this.el.threadInput.value = this.newThreadId();
    this.el.uploadForm.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.submit();
    });
    root.querySelector("#input-mode")?.addEventListener("change", () => this.applyInputMode());
    this.el.recordToggle.addEventListener("click", () => void this.toggleRecording());
    if (!recorder) {
      this.el.recordToggle.disabled = true;
      this.el.recordStatus.textContent = "이 환경에서는 녹음을 쓸 수 없습니다. 음성 파일이나 텍스트로 입력하세요.";
    }
    this.renderGuides();
    this.applyInputMode();
    this.el.historyForm.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.showHistory(this.el.historyInput.value);
    });
    this.ready = this.showAudioMode();
  }

  /** Which input the upload form sends. */
  get inputMode(): InputMode {
    // Read the live property: some DOMs match :checked against the initial attribute.
    const radios = this.root.querySelectorAll<HTMLInputElement>('input[name="input-mode"]');
    const value = [...radios].find((radio) => radio.checked)?.value;
    return INPUT_MODES.find((mode) => mode === value) ?? "record";
  }

  /** Starts or stops the microphone. Stopping keeps the take for preview and submit. */
  async toggleRecording(): Promise<void> {
    const recorder = this.recorder;
    if (!recorder || this.recorderState === "starting" || this.recorderState === "stopping") return;
    if (this.recorderState === "recording") {
      await this.stopRecording();
      return;
    }
    this.recorderState = "starting";
    this.el.recordStatus.className = "muted";
    this.el.recordStatus.textContent = "마이크를 여는 중… 브라우저가 권한을 물으면 허용하세요.";
    try {
      await recorder.start();
    } catch (error) {
      this.recorderState = "idle";
      this.el.recordStatus.className = "status-error";
      this.el.recordStatus.textContent = error instanceof Error ? error.message : String(error);
      return;
    }
    this.clearTake();
    this.recorderState = "recording";
    this.recordingStartedAt = Date.now();
    this.el.recordField.dataset.state = "recording";
    this.el.recordToggle.textContent = "■ 녹음 중지";
    this.el.recordToggle.setAttribute("aria-pressed", "true");
    this.el.recordStatus.textContent = `녹음 중 · 받는 사람, 요청 내용, 마감일을 말한 뒤 중지하세요. 최대 ${RECORDING_MAX_SECONDS / 60}분.`;
    this.el.recordTime.textContent = "0:00";
    this.recordTimer = setInterval(() => {
      const elapsed = (Date.now() - this.recordingStartedAt) / 1000;
      this.el.recordTime.textContent = formatDuration(elapsed);
      if (elapsed >= RECORDING_MAX_SECONDS) void this.stopRecording();
    }, 250);
  }

  private async stopRecording(): Promise<void> {
    if (!this.recorder || this.recorderState !== "recording") return;
    this.recorderState = "stopping";
    clearInterval(this.recordTimer);
    try {
      const take = await this.recorder.stop();
      this.recording = take;
      const seconds = take.samples.length / take.sampleRate;
      this.el.recordTime.textContent = formatDuration(seconds);
      this.el.recordStatus.className = "muted";
      this.el.recordStatus.textContent = `녹음 완료 (${formatDuration(seconds)}). 들어 보고 "처리 시작"을 누르거나, 다시 녹음하세요.`;
      this.showPreview(take);
    } catch (error) {
      this.el.recordStatus.className = "status-error";
      this.el.recordStatus.textContent = error instanceof Error ? error.message : String(error);
    } finally {
      this.recorderState = "idle";
      delete this.el.recordField.dataset.state;
      this.el.recordToggle.textContent = this.recording ? "● 다시 녹음" : "● 녹음 시작";
      this.el.recordToggle.setAttribute("aria-pressed", "false");
    }
  }

  private showPreview(take: Recording): void {
    const urls = this.doc.defaultView?.URL;
    if (!urls?.createObjectURL) return;
    // Same 16 kHz 16-bit WAV the service sends, so the user hears what the backend gets.
    const wav = encodeWav(resample(take.samples, take.sampleRate, RECORDING_SAMPLE_RATE), RECORDING_SAMPLE_RATE);
    this.previewUrl = urls.createObjectURL(new Blob([wav as BlobPart], { type: "audio/wav" }));
    this.el.recordPreview.src = this.previewUrl;
    this.el.recordPreview.hidden = false;
  }

  private clearTake(): void {
    this.recording = null;
    if (this.previewUrl) this.doc.defaultView?.URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = null;
    this.el.recordPreview.removeAttribute("src");
    this.el.recordPreview.hidden = true;
  }

  private formValues() {
    const value = (name: MemoField) =>
      this.root.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)?.value ?? "";
    return {
      recipientName: value("recipientName"),
      recipientEmail: value("recipientEmail"),
      request: value("request"),
      dueDate: value("dueDate"),
    };
  }

  private showFieldErrors(errors: Partial<Record<MemoField, string>>): void {
    for (const field of FORM_FIELDS) {
      const input = this.root.querySelector<HTMLElement>(`[name="${field}"]`);
      const slot = this.root.querySelector<HTMLElement>(`[data-error-for="${field}"]`);
      const message = errors[field] ?? "";
      if (slot) slot.textContent = message;
      if (message) input?.setAttribute("aria-invalid", "true");
      else input?.removeAttribute("aria-invalid");
    }
  }

  async submit(): Promise<void> {
    const threadId = this.el.threadInput.value;
    const mode = this.inputMode;
    if (mode === "record" && this.recorderState === "recording") await this.stopRecording();
    this.showFieldErrors({});
    this.setPhase(
      "loading",
      mode === "text" || mode === "form" ? "메모를 분석하고 메일을 작성하는 중입니다…" : "음성을 분석하고 메일을 작성하는 중입니다…",
    );
    this.outcome = undefined;
    this.displayedHistory = undefined;
    this.el.result.replaceChildren();
    this.el.history.replaceChildren();
    this.el.historyStatus.replaceChildren();
    const uploadSeq = ++this.historySeq; // a lookup started before this upload is now stale
    try {
      const result =
        mode === "text"
          ? await this.service.submitText(threadId, this.el.memoText.value)
          : mode === "form"
            ? await this.service.submitFields(threadId, this.formValues())
            : mode === "record"
              ? await this.service.submitRecording(threadId, this.recording)
              : await this.service.submit(threadId, this.el.fileInput.files?.[0] ?? null);
      this.showOutcome(result);
      // Do not overwrite an ID the user entered for the next recording while
      // this upload was in flight.
      if (this.el.threadInput.value === threadId) this.el.threadInput.value = this.newThreadId();
      await this.followHistory(uploadSeq, result.threadId);
    } catch (error) {
      if (error instanceof FieldErrors) this.showFieldErrors(error.fields);
      this.showError(error);
    }
  }

  /**
   * Answer the reprompt question of a `needs_input` thread. The question card
   * stays visible until the new result arrives, so a failed answer can be retried.
   */
  async clarify(threadId: string, answer: string, questionId?: string): Promise<void> {
    this.setPhase("loading", "보충한 내용으로 다시 분석하는 중입니다…");
    const seq = ++this.historySeq; // this answer is now the latest history intent
    try {
      const result = await this.service.clarify(threadId, answer, questionId);
      this.showOutcome(result);
      await this.followHistory(seq, result.threadId);
    } catch (error) {
      this.showError(error);
    }
  }

  private showOutcome(result: VoiceMailResult, keepLoading = false): void {
    const history = this.displayedHistory?.threadId === result.threadId ? this.displayedHistory : undefined;
    if (history && questionProgress(history) > questionProgress(result)) result = history;
    const current = this.outcome;
    if (current?.threadId === result.threadId && questionProgress(current) > questionProgress(result)) {
      result = current;
    } else {
      this.outcome = result;
      this.renderResult(this.el.result, result, true);
    }
    if (history && questionProgress(history) < questionProgress(result)) {
      this.clearOutdatedHistory();
    } else if (history) {
      const draft = this.el.history.querySelector<HTMLFormElement>(".clarify-form");
      restoreDraft(draft, this.el.result);
      draft?.remove();
    }
    if (keepLoading) return;
    const view = new ResultView(result);
    this.setPhase(
      "done",
      view.isAwaitingInput
        ? "추가 정보 필요 · 아래 질문에 답하면 이어서 진행합니다."
        : `처리 완료: ${view.statusLabel}`,
    );
  }

  /** Auto-load the same thread's history unless a newer lookup took over meanwhile. */
  private async followHistory(seq: number, threadId: string): Promise<void> {
    if (seq !== this.historySeq) return;
    this.el.historyInput.value = threadId;
    await this.showHistory(threadId);
  }

  private applyInputMode(): void {
    const mode = this.inputMode;
    this.el.recordField.hidden = mode !== "record";
    this.el.audioField.hidden = mode !== "audio";
    this.el.formField.hidden = mode !== "form";
    this.el.textField.hidden = mode !== "text";
    if (mode !== "record" && this.recorderState === "recording") void this.stopRecording();
  }

  /** Lists what a memo needs, next to the recorder, the item form and the free-text box. */
  private renderGuides(): void {
    const d = this.doc;
    for (const slot of this.root.querySelectorAll<HTMLElement>(".memo-guide")) {
      const list = d.createElement("ul");
      const item = (tag: string, value: string) => {
        const li = d.createElement("li");
        li.append(text(d, "strong", tag), ` ${value}`);
        list.append(li);
      };
      for (const v of MEMO_GUIDE.required) item("필수", v);
      for (const v of MEMO_GUIDE.conditional) item("조건부", v);
      for (const v of MEMO_GUIDE.optional) item("선택", v);
      slot.replaceChildren(text(d, "p", slot.dataset.title ?? "메일에 필요한 정보", "guide-title"), list);
    }
  }

  async showHistory(threadId: string): Promise<void> {
    const seq = ++this.historySeq;
    const card = this.el.history.querySelector<HTMLElement>(".card-input");
    const draft = card?.dataset.threadId === threadId.trim()
      ? card.querySelector<HTMLFormElement>(".clarify-form")
      : null;
    const loading = text(this.doc, "p", "이력을 불러오는 중…", "muted");
    this.el.historyStatus.replaceChildren(); // the previous lookup's error no longer applies
    // Keep the existing editor available while checking its question again.
    if (!draft) this.displayedHistory = undefined;
    (draft ? this.el.historyStatus : this.el.history).replaceChildren(loading);
    try {
      const history = await this.service.loadHistory(threadId);
      if (seq !== this.historySeq) return; // a newer lookup or upload owns the panel
      this.renderHistory(history, draft);
      this.el.historyStatus.replaceChildren();
    } catch (error) {
      if (seq !== this.historySeq) return;
      if (!draft) this.el.history.replaceChildren();
      this.showHistoryError(error);
    }
  }

  private async showAudioMode(): Promise<void> {
    const d = this.doc;
    try {
      const mode = await this.service.loadAudioMode();
      if (mode === "demo") {
        const banner = d.createElement("p");
        banner.id = "demo-banner";
        banner.className = "demo-banner";
        banner.setAttribute("role", "note");
        banner.append(
          text(d, "strong", "데모 모드"),
          " · 백엔드가 예시 음성 분석 결과를 사용합니다. 표시되는 수신자·용건·기한은 올린 녹음을 실제로 분석한 결과가 아닙니다. 직접 녹음한 음성은 이 모드에서 분석되지 않으니, 녹음은 음성 분석 모드(Gemini)에서 쓰고 데모에서는 예시 WAV나 텍스트로 시험하세요.",
        );
        this.el.modeNotice.replaceChildren(banner);
      } else {
        this.el.modeNotice.replaceChildren();
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const notice = text(
        d,
        "p",
        `음성 모드를 확인할 수 없습니다. 결과가 실제 음성 분석인지 예시(데모) 분석인지 알 수 없으니 백엔드 상태를 확인하세요. (${reason})`,
        "mode-unknown",
      );
      notice.id = "mode-unknown";
      notice.setAttribute("role", "note");
      this.el.modeNotice.replaceChildren(notice);
    }
  }

  private get doc(): Document {
    return this.root.ownerDocument;
  }

  private setPhase(phase: Phase, message: string): void {
    this.root.dataset.phase = phase;
    this.el.submit.disabled = phase === "loading";
    for (const b of this.root.querySelectorAll<HTMLButtonElement>(".clarify-form button")) {
      b.disabled = phase === "loading";
    }
    this.el.status.className = `status status-${phase}`;
    this.el.status.textContent = message;
  }

  private showError(error: unknown): void {
    this.setPhase("error", errorText(error));
  }

  private showHistoryError(error: unknown): void {
    this.el.historyStatus.className = "status status-error";
    this.el.historyStatus.textContent = errorText(error);
  }

  /** `interactive`: a `needs_input` card gets the answer form (only one per thread on screen). */
  private renderResult(container: HTMLElement, result: VoiceMailResult, interactive = false): void {
    const view = new ResultView(result);
    const d = this.doc;
    const card = d.createElement("article");
    const kind = view.isSimulatedSend ? "card-sent" : view.isAwaitingInput ? "card-input" : "card-review";
    card.className = `card ${kind}`;
    card.dataset.status = result.status;
    card.dataset.threadId = result.threadId;

    const badge = text(d, "span", view.statusLabel, "badge");
    const head = d.createElement("header");
    head.append(badge, text(d, "code", result.threadId, "thread"));
    card.append(head);

    if (view.isAwaitingInput) {
      this.renderReprompt(card, result, view, interactive);
      container.replaceChildren(card);
      return;
    }

    if (view.reasonLabel) card.append(text(d, "p", `보류 사유: ${view.reasonLabel}`, "reason"));
    if (view.limitNote) card.append(text(d, "p", view.limitNote, "limit-note"));

    const dl = d.createElement("dl");
    const rows: [string, string][] = [
      ["수신자", view.recipientLabel],
      ["마감", result.dueDate ?? "없음"],
      ["품질 점수", view.scoreLabel],
      ["보완 횟수", `${result.revisionCount}회`],
    ];
    if (view.contactChangeLabel) rows.push(["주소록", view.contactChangeLabel]);
    if (view.inputLabel) rows.push(["입력", view.inputLabel]);
    for (const [k, v] of rows) dl.append(text(d, "dt", k), text(d, "dd", v));
    card.append(dl);
    if (result.transcript) card.append(text(d, "p", `인식한 내용: ${result.transcript}`, "transcript"));

    card.append(text(d, "h3", result.subject ?? "(제목 없음)", "subject"));
    card.append(text(d, "pre", result.body ?? "(본문 없음)", "body"));
    if (result.feedback) card.append(text(d, "p", `검수 피드백: ${result.feedback}`, "feedback"));
    container.replaceChildren(card);
  }

  private renderReprompt(card: HTMLElement, result: VoiceMailResult, view: ResultView, interactive: boolean): void {
    const d = this.doc;
    if (view.reasonLabel) card.append(text(d, "p", `다시 묻는 이유: ${view.reasonLabel}`, "reason"));
    if (result.transcript) card.append(text(d, "p", `인식한 내용: ${result.transcript}`, "transcript"));
    const reprompt = result.reprompt;
    if (!reprompt) return;
    card.append(text(d, "p", reprompt.question, "reprompt-question"));
    const meta = [view.inputLabel && `입력: ${view.inputLabel}`, view.attemptLabel, view.missingLabel && `빠진 항목: ${view.missingLabel}`]
      .filter(Boolean)
      .join(" · ");
    if (meta) card.append(text(d, "p", meta, "muted reprompt-meta"));
    const help = explainReprompt(result);
    card.append(this.renderRepromptHelp(help));
    if (!interactive) return;

    const form = d.createElement("form");
    form.className = "clarify-form";
    form.dataset.questionKey = reprompt.questionId ?? String(reprompt.attempt);
    const label = d.createElement("label");
    label.append("답변 (텍스트)");
    const answer = d.createElement("textarea");
    answer.className = "clarify-text";
    answer.rows = 3;
    answer.maxLength = MEMO_MAX_LENGTH;
    answer.placeholder = "예: 받는 사람은 서지아입니다.";
    label.append(answer);
    const send = text(d, "button", "답변 보내기") as HTMLButtonElement;
    send.type = "submit";
    send.disabled = this.root.dataset.phase === "loading";
    form.append(label);
    if (help.suggestion) {
      const suggestion = help.suggestion;
      answer.placeholder = `예: ${suggestion}`;
      const fill = text(d, "button", "예시를 답변란에 넣기", "secondary fill-suggestion") as HTMLButtonElement;
      fill.type = "button";
      fill.addEventListener("click", () => {
        answer.value = suggestion;
        answer.focus();
        const at = help.placeholder ? suggestion.indexOf(help.placeholder) : -1;
        if (at >= 0) answer.setSelectionRange(at, at + help.placeholder!.length);
      });
      form.append(fill);
    }
    form.append(send);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.clarify(result.threadId, answer.value, reprompt.questionId);
    });
    card.append(form);
  }

  /** "What we understood / what is missing and why / what to type" block of a reprompt card. */
  private renderRepromptHelp(help: ReturnType<typeof explainReprompt>): HTMLElement {
    const d = this.doc;
    const box = d.createElement("div");
    box.className = "reprompt-help";
    box.append(text(d, "p", "지금까지 알아들은 내용", "help-title"));
    const dl = d.createElement("dl");
    dl.className = "understood";
    for (const { label, value } of help.understood) {
      dl.append(text(d, "dt", label), text(d, "dd", value ?? "인식 못함", value ? "ok" : "missing"));
    }
    box.append(dl);
    if (help.items.length > 0) {
      box.append(text(d, "p", "부족한 내용과 입력 방법", "help-title"));
      const list = d.createElement("ul");
      list.className = "help-items";
      for (const item of help.items) {
        const li = d.createElement("li");
        li.dataset.field = item.field;
        li.append(text(d, "strong", item.label), text(d, "span", ` ${item.problem}`, "problem"), text(d, "span", item.howTo, "how-to"));
        list.append(li);
      }
      box.append(list);
    }
    if (help.suggestion) {
      const p = d.createElement("p");
      p.className = "suggestion";
      p.append(text(d, "strong", "이렇게 답해 보세요: "), help.suggestion);
      box.append(p);
      if (help.placeholder) {
        box.append(text(d, "p", `'${help.placeholder}' 부분은 실제 이메일 주소로 바꿔 주세요.`, "muted placeholder-note"));
      }
    }
    return box;
  }

  private renderHistory(history: VoiceMailHistory, draft: HTMLFormElement | null): void {
    const d = this.doc;
    const current = this.outcome;
    const sameThread = current?.threadId === history.threadId;
    if (sameThread) {
      const currentProgress = questionProgress(current);
      const historyProgress = questionProgress(history.result);
      if (historyProgress < currentProgress) {
        this.clearOutdatedHistory();
        return;
      }
      if (historyProgress > currentProgress) {
        this.showOutcome(history.result, this.root.dataset.phase === "loading");
      }
    }
    const wrap = d.createElement("div");
    wrap.append(text(d, "h3", `thread ${history.threadId} 실행 단계`));
    const list = d.createElement("ol");
    list.className = "steps";
    for (const step of history.steps) list.append(text(d, "li", step.name));
    if (history.steps.length === 0) list.append(text(d, "li", "기록된 단계 없음", "muted"));
    wrap.append(list);
    const final = d.createElement("div");
    // The matching upper card owns the active question. Other threads can be answered here.
    this.renderResult(final, history.result, !sameThread);
    restoreDraft(draft, final);
    wrap.append(text(d, "h3", "최종 상태"), final);
    this.el.history.replaceChildren(wrap);
    this.displayedHistory = history.result;
  }

  private clearOutdatedHistory(): void {
    this.displayedHistory = undefined;
    this.el.history.replaceChildren(text(this.doc, "p", "최신 결과는 위에서 확인할 수 있습니다.", "muted"));
  }
}

function restoreDraft(draft: HTMLFormElement | null, container: HTMLElement): void {
  const nextForm = container.querySelector<HTMLFormElement>(".clarify-form");
  const nextAnswer = nextForm?.querySelector("textarea");
  if (draft && nextForm?.dataset.questionKey === draft.dataset.questionKey && nextAnswer) {
    nextAnswer.value = draft.querySelector("textarea")?.value ?? "";
  }
}

// An accepted answer advances the attempt; any terminal result ends the questions.
function questionProgress(result: VoiceMailResult): number {
  return result.status === "needs_input" ? (result.reprompt?.attempt ?? 0) : Infinity;
}

function errorText(error: unknown): string {
  const title = error instanceof ApiError ? ERROR_TITLES[error.kind] : "알 수 없는 오류";
  const message = error instanceof Error ? error.message : String(error);
  const status = error instanceof ApiError && error.status !== null ? ` (HTTP ${error.status})` : "";
  const retry =
    error instanceof ApiError && RETRY_LATER.has(error.kind)
      ? " · 잠시 후 다시 시도하세요. 자동으로 다시 요청하지 않습니다."
      : "";
  return `${title}${status}: ${message}${retry}`;
}

function text(d: Document, tag: keyof HTMLElementTagNameMap, value: string, className?: string): HTMLElement {
  const node = d.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function template(d: Document): DocumentFragment {
  const t = d.createElement("template");
  t.innerHTML = `<div id="mode-notice"></div>
  <header class="top">
    <h1>음성 메일</h1>
    <p class="lead">음성이나 메모를 남기면 받는 사람, 용건, 마감일을 찾아 업무 메일을 써 드려요. 내용이 부족하면 보내기 전에 먼저 물어볼게요. 지금은 모의 발송이라 실제 메일은 나가지 않아요.</p>
  </header>
  <section class="panel">
    <h2>새 메일 쓰기</h2>
    <form id="upload-form">
      <label class="thread-field">요청 ID (thread_id) <input id="thread-id" name="thread_id" required maxlength="128" autocomplete="off"></label>
      <fieldset id="input-mode" class="input-mode">
        <legend>입력 방식</legend>
        <label class="choice"><input type="radio" name="input-mode" value="record" checked> 음성 녹음</label>
        <label class="choice"><input type="radio" name="input-mode" value="audio"> 음성 파일</label>
        <label class="choice"><input type="radio" name="input-mode" value="form"> 항목 입력</label>
        <label class="choice"><input type="radio" name="input-mode" value="text"> 자유 문장</label>
      </fieldset>
      <div id="record-field" class="record-field">
        <div class="recorder">
          <button id="record-toggle" type="button" class="record-button" aria-pressed="false">● 녹음 시작</button>
          <span id="record-time" class="record-time" aria-live="off">0:00</span>
        </div>
        <p id="record-status" class="muted" role="status" aria-live="polite">버튼을 누르고 말한 뒤 다시 눌러 멈추세요. 녹음은 이 브라우저 안에서만 WAV로 만들어 전송합니다.</p>
        <audio id="record-preview" controls hidden></audio>
        <div class="memo-guide" data-title="이렇게 말해 주세요"></div>
        <p class="example muted">예: "서지아 님께, 12월 9일까지 회의 안건 초안을 검토하고 회신해 달라고 메일 보내 줘."</p>
      </div>
      <label id="audio-field" hidden>WAV 파일 <input id="audio" name="audio" type="file" accept=".wav,audio/wav"></label>
      <div id="form-field" class="form-field" hidden>
        <div class="memo-guide" data-title="입력 항목 안내"></div>
        <label><span class="label-text">받는 사람 이름 <span class="req">필수</span></span><input name="recipientName" autocomplete="off" placeholder="예: 서지아"><span class="field-error" data-error-for="recipientName"></span></label>
        <label><span class="label-text">받는 사람 이메일 <span class="opt">처음 보내는 사람이면 필수</span></span><input name="recipientEmail" type="email" autocomplete="off" placeholder="name@example.com"><span class="field-error" data-error-for="recipientEmail"></span></label>
        <label class="wide"><span class="label-text">요청 내용 <span class="req">필수</span></span><textarea name="request" rows="3" maxlength="1800" placeholder="예: 회의 안건 초안을 검토하고 의견을 회신해 주세요."></textarea><span class="field-error" data-error-for="request"></span></label>
        <label><span class="label-text">마감일 <span class="opt">선택</span></span><input name="dueDate" type="date"><span class="field-error" data-error-for="dueDate"></span></label>
      </div>
      <div id="text-field" class="memo-field" hidden>
        <div class="memo-guide" data-title="문장에 꼭 넣어 주세요"></div>
        <label>메모 <textarea id="memo-text" name="text" rows="4" maxlength="2000" placeholder="예: 테스트(test123@test.org) 님께 2026년 12월 4일까지 회의 자료를 공유해 주세요."></textarea></label>
      </div>
      <button id="submit" type="submit">처리 시작</button>
    </form>
    <p id="status" class="status" role="status" aria-live="polite"></p>
    <div id="result"></div>
  </section>
  <section class="panel">
    <h2>처리 이력 보기</h2>
    <form id="history-form">
      <label>thread_id <input id="history-thread-id" required maxlength="128" autocomplete="off"></label>
      <button type="submit">조회</button>
    </form>
    <p id="history-status" class="status" role="status" aria-live="polite"></p>
    <div id="history"></div>
  </section>`;
  return t.content;
}
