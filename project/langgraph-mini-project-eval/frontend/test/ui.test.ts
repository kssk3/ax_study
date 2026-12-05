// @vitest-environment happy-dom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpVoiceMailApi } from "../src/adapters/http/HttpVoiceMailApi.js";
import { ApiError } from "../src/application/ports.js";
import { VoiceMailService } from "../src/application/VoiceMailService.js";
import type { VoiceMailResult } from "../src/domain/VoiceMail.js";
import { App } from "../src/ui/App.js";
import { oversizedWav, startMock, wavFile } from "./helpers.js";

let mock: Awaited<ReturnType<typeof startMock>>;
let root: HTMLElement;
let app: App;
let counter = 0;

beforeAll(async () => {
  mock = await startMock(50);
});
afterAll(() => mock.close());

beforeEach(async () => {
  document.body.innerHTML = '<main id="app"></main>';
  root = document.getElementById("app")!;
  app = new App(root, new VoiceMailService(new HttpVoiceMailApi(mock.baseUrl)), () => `ui-${++counter}`);
  await app.ready;
});

const $ = (sel: string) => root.querySelector<HTMLElement>(sel)!;

function fakeResult(threadId: string) {
  return {
    threadId, status: "simulated_sent" as const, stopReason: null, recipientName: "서지아",
    recipientEmail: "jia.seo@example.com", subject: `s-${threadId}`, body: "b", dueDate: "2026-12-09",
    score: 4, feedback: null, revisionCount: 0, contactChange: null,
  };
}

function pendingResult(threadId: string, attempt: number): VoiceMailResult {
  return {
    ...fakeResult(threadId),
    status: "needs_input",
    reprompt: {
      question: `확인 질문 ${attempt}`, questionId: `question-${attempt}`, missing: ["recipient"], attempt, maxAttempts: 2,
    },
  };
}

/** In-memory port; individual tests override the methods they race. */
function fakeApi() {
  return {
    config: async () => ({ audioMode: "demo" }) as { audioMode: unknown },
    process: async (threadId: string) => fakeResult(threadId),
    processText: async (threadId: string) => fakeResult(threadId),
    clarify: async (threadId: string) => fakeResult(threadId),
    history: async (threadId: string) => ({ threadId, result: fakeResult(threadId), steps: [{ name: `step-${threadId}` }] }),
  };
}

function selectMode(mode: "record" | "audio" | "form" | "text") {
  const radio = root.querySelector<HTMLInputElement>(`input[name="input-mode"][value="${mode}"]`)!;
  radio.checked = true;
  radio.dispatchEvent(new Event("change", { bubbles: true }));
}

async function choose(threadId: string, file: File | null) {
  ($("#thread-id") as HTMLInputElement).value = threadId;
  selectMode("audio");
  const input = $("#audio") as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: file ? [file] : [] });
}

describe("browser flow against the mock API", () => {
  it("shows loading, then a simulated-send card and the thread history", async () => {
    await choose("ui-sent", await wavFile("known-recipient.wav"));
    const pending = app.submit();
    expect(root.dataset.phase).toBe("loading");
    expect(($("#submit") as HTMLButtonElement).disabled).toBe(true);
    await pending;

    expect(root.dataset.phase).toBe("done");
    const card = $("#result .card");
    expect(card.dataset.status).toBe("simulated_sent");
    expect(card.textContent).toContain("모의 발송 완료 (실제 메일 아님)");
    expect(card.textContent).toContain("서지아 <jia.seo@example.com>");
    expect(card.textContent).toContain("2026-12-09");
    expect([...root.querySelectorAll("#history .steps li")].map((li) => li.textContent))
      .toEqual(["process_audio", "sync_contacts", "critique_draft", "send_email"]);
    expect(($("#thread-id") as HTMLInputElement).value).toMatch(/^ui-\d+$/);
  });

  it("asks for the missing recipient instead of sending (reprompt card)", async () => {
    await choose("ui-miss", await wavFile("missing-recipient.wav"));
    await app.submit();
    const card = $("#result .card");
    expect(card.dataset.status).toBe("needs_input");
    expect(card.textContent).toContain("추가 정보 필요");
    expect(card.textContent).toContain("수신자를 찾지 못함");
    expect(card.querySelector(".reprompt-question")?.textContent).toContain("수신자");
    expect(card.querySelector("form.clarify-form")).not.toBeNull();
    expect(card.textContent).not.toContain("모의 발송 완료");
  });

  it("text mode: switching hides the file field and a typed memo is sent", async () => {
    const textRadio = root.querySelector<HTMLInputElement>('input[name="input-mode"][value="text"]')!;
    expect(($("#text-field") as HTMLElement).hidden).toBe(true);
    textRadio.checked = true;
    textRadio.dispatchEvent(new Event("change", { bubbles: true }));
    expect(($("#text-field") as HTMLElement).hidden).toBe(false);
    expect(($("#audio-field") as HTMLElement).hidden).toBe(true);

    ($("#thread-id") as HTMLInputElement).value = "ui-text";
    ($("#memo-text") as HTMLTextAreaElement).value = "서지아 님께 회의 안건 검토를 12월 9일까지 부탁드려 주세요.";
    await app.submit();
    const card = $("#result .card");
    expect(card.dataset.status).toBe("simulated_sent");
    expect(card.textContent).toContain("텍스트");
    expect([...root.querySelectorAll("#history .steps li")].map((li) => li.textContent))
      .toEqual(["process_text", "sync_contacts", "critique_draft", "send_email"]);
  });

  it("text mode: a blank memo is rejected locally", async () => {
    const textRadio = root.querySelector<HTMLInputElement>('input[name="input-mode"][value="text"]')!;
    textRadio.checked = true;
    textRadio.dispatchEvent(new Event("change", { bubbles: true }));
    ($("#memo-text") as HTMLTextAreaElement).value = "   ";
    await app.submit();
    expect($("#status").textContent).toBe("입력 오류: 메모 내용을 입력하세요.");
  });

  it("reprompt flow: a noisy recording asks again, the typed answer completes the mail", async () => {
    const bytes = await (await wavFile("known-recipient.wav")).arrayBuffer();
    await choose("ui-noisy", new File([bytes], "noisy-memo.wav", { type: "audio/wav" }));
    await app.submit();
    let card = $("#result .card");
    expect(card.dataset.status).toBe("needs_input");
    expect(card.textContent).toContain("알아들을 수 없음");
    expect(card.textContent).toContain("보충 1 / 2회");
    expect($("#history .card").dataset.status).toBe("needs_input");

    const answer = card.querySelector<HTMLTextAreaElement>(".clarify-text")!;
    answer.value = "받는 사람은 서지아, 회의 안건 검토를 12월 9일까지 부탁하는 내용입니다.";
    await app.clarify("ui-noisy", answer.value);
    card = $("#result .card");
    expect(card.dataset.status).toBe("simulated_sent");
    expect($("#status").textContent).toContain("처리 완료");
    expect([...root.querySelectorAll("#history .steps li")].map((li) => li.textContent)).toEqual([
      "process_audio", "request_clarification", "apply_clarification",
      "sync_contacts", "critique_draft", "send_email",
    ]);
  });

  // Contract: answer the exact question shown on the card; legacy cards still send only text.
  it.each(["question-2", undefined])("submits the shown question ID when present (%s)", async (questionId) => {
    const threadId = "ui-question-id";
    const pending = {
      ...fakeResult(threadId),
      status: "needs_input",
      reprompt: { question: "수신자는 누구인가요?", missing: ["recipient"], attempt: 2, maxAttempts: 2, questionId },
    };
    const complete = fakeResult(threadId);
    const outgoing: unknown[] = [];
    const fetchFn: typeof fetch = async (url, init) => {
      if (String(url).endsWith("/config")) return Response.json({ audioMode: "demo" });
      if (String(url).endsWith("/process")) return Response.json(pending);
      if (String(url).endsWith("/clarify")) {
        outgoing.push(JSON.parse(String(init?.body)));
        return Response.json(complete);
      }
      return Response.json({ threadId, result: pending, steps: [] });
    };
    app = new App(root, new VoiceMailService(new HttpVoiceMailApi("", fetchFn)), () => "new-thread");
    await app.ready;
    await choose(threadId, await wavFile("missing-recipient.wav"));
    await app.submit();

    const form = root.querySelector<HTMLFormElement>("#result form.clarify-form")!;
    const text = "받는 사람은 서지아입니다.";
    form.querySelector("textarea")!.value = text;
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));

    await vi.waitFor(() => expect(root.dataset.phase).toBe("done"));
    expect(outgoing).toEqual([questionId === undefined ? { text } : { text, questionId }]);
  });

  // Contract: only the latest question on a thread is answerable.
  it("replaces the original question with the newer question from refreshed history", async () => {
    const threadId = "ui-refreshed-question";
    let current = pendingResult(threadId, 1);
    const answers = vi.fn(async (_id: string, _text: string, _questionId?: string) => {
      current = fakeResult(threadId);
      return current;
    });
    const api = {
      ...fakeApi(),
      process: async () => current,
      history: async () => ({ threadId, result: current, steps: [] }),
      clarify: answers,
    };
    const refreshed = new App(root, new VoiceMailService(api), () => "next");
    await choose(threadId, await wavFile("missing-recipient.wav"));
    await refreshed.submit();
    const typed = "답변 초안";
    root.querySelector<HTMLTextAreaElement>(".clarify-form textarea")!.value = typed;
    await refreshed.showHistory(threadId);
    expect(root.querySelectorAll(".clarify-form")).toHaveLength(1);
    expect(root.querySelector<HTMLTextAreaElement>(".clarify-form textarea")!.value).toBe(typed);

    current = pendingResult(threadId, 2);
    await refreshed.showHistory(threadId);
    expect(root.querySelectorAll(".clarify-form")).toHaveLength(1);
    expect(root.textContent).not.toContain("확인 질문 1");
    const form = root.querySelector<HTMLFormElement>(".clarify-form")!;
    expect(form.closest(".card")?.textContent).toContain("확인 질문 2");
    const text = "수신자는 서지아입니다.";
    const entry = form.querySelector("textarea")!;
    expect(entry.value).toBe("");
    entry.value = text;
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(root.querySelector(".clarify-form")).toBeNull());
    expect(answers).toHaveBeenCalledExactlyOnceWith(threadId, text, "question-2");
  });

  it("removes an active answer form when refreshed history is completed", async () => {
    const threadId = "ui-refreshed-completion";
    const pending = pendingResult(threadId, 1);
    let historyResult = pending;
    const api = {
      ...fakeApi(),
      process: async () => pending,
      history: async () => ({ threadId, result: historyResult, steps: [] }),
    };
    const refreshed = new App(root, new VoiceMailService(api), () => "next");
    await choose(threadId, await wavFile("missing-recipient.wav"));
    await refreshed.submit();
    expect(root.querySelector(".clarify-form")).not.toBeNull();

    historyResult = fakeResult(threadId);
    await refreshed.showHistory(threadId);
    expect(root.querySelector(".clarify-form")).toBeNull();
    expect(root.textContent).not.toContain("확인 질문 1");
  });

  it("keeps a typed answer when refreshing the same history-only question", async () => {
    const threadId = "ui-history-only";
    const api = {
      ...fakeApi(),
      history: async () => ({ threadId, result: pendingResult(threadId, 1), steps: [] }),
    };
    const refreshed = new App(root, new VoiceMailService(api), () => "next");
    await refreshed.showHistory(threadId);
    const typed = "아직 보내지 않은 답변";
    root.querySelector<HTMLTextAreaElement>(".clarify-form textarea")!.value = typed;

    await refreshed.showHistory(threadId);
    expect(root.querySelectorAll(".clarify-form")).toHaveLength(1);
    expect(root.querySelector<HTMLTextAreaElement>(".clarify-form textarea")!.value).toBe(typed);
  });

  it("does not let a delayed lookup regress a newer accepted question", async () => {
    const threadId = "ui-delayed-older-question";
    const first = pendingResult(threadId, 1);
    const stale = { threadId, result: first, steps: [] };
    let releaseLookup!: (value: typeof stale) => void;
    let releaseAnswer!: (value: VoiceMailResult) => void;
    const lookup = new Promise<typeof stale>((resolve) => { releaseLookup = resolve; });
    const answer = new Promise<VoiceMailResult>((resolve) => { releaseAnswer = resolve; });
    const history = vi.fn().mockResolvedValueOnce(stale).mockReturnValueOnce(lookup);
    const api = { ...fakeApi(), process: async () => first, clarify: () => answer, history };
    const refreshed = new App(root, new VoiceMailService(api), () => "next");
    await choose(threadId, await wavFile("missing-recipient.wav"));
    await refreshed.submit();

    const clarification = refreshed.clarify(threadId, "아직 모르겠습니다.", "question-1");
    const delayedLookup = refreshed.showHistory(threadId);
    releaseAnswer(pendingResult(threadId, 2));
    await clarification;
    releaseLookup(stale);
    await delayedLookup;
    expect(root.querySelector("#history > p.muted")?.textContent).toBe("최신 결과는 위에서 확인할 수 있습니다.");
    expect($("#history-status").textContent).toBe("");
    expect(root.querySelectorAll(".clarify-form")).toHaveLength(1);
    expect(root.textContent).toContain("확인 질문 2");
    expect(root.textContent).not.toContain("확인 질문 1");
  });

  it("keeps a newer history question when the original submit response arrives late", async () => {
    const threadId = "ui-late-submit-question";
    const first = pendingResult(threadId, 1);
    const second = pendingResult(threadId, 2);
    let releaseSubmit!: (value: VoiceMailResult) => void;
    const response = new Promise<VoiceMailResult>((resolve) => { releaseSubmit = resolve; });
    const api = {
      ...fakeApi(),
      process: () => response,
      history: async () => ({ threadId, result: second, steps: [] }),
    };
    const refreshed = new App(root, new VoiceMailService(api), () => "next");
    await choose(threadId, await wavFile("missing-recipient.wav"));
    const upload = refreshed.submit();
    await refreshed.showHistory(threadId);
    const typed = "두 번째 질문의 답변 초안";
    root.querySelector<HTMLTextAreaElement>(".clarify-form textarea")!.value = typed;

    releaseSubmit(first);
    await upload;
    expect(root.querySelectorAll(".clarify-form")).toHaveLength(1);
    expect(root.querySelector<HTMLTextAreaElement>(".clarify-form textarea")!.value).toBe(typed);
    expect(root.textContent).toContain("확인 질문 2");
    expect(root.textContent).not.toContain("확인 질문 1");
  });

  it("reprompt flow: a blank answer is rejected locally and the question stays", async () => {
    await choose("ui-blank-answer", await wavFile("missing-recipient.wav"));
    await app.submit();
    await app.clarify("ui-blank-answer", "  ");
    expect($("#status").textContent).toBe("입력 오류: 보충할 내용을 입력하세요.");
    expect($("#result .card").dataset.status).toBe("needs_input");
  });

  it("shows distinct error messages for 404, 409, 500 and local validation", async () => {
    await app.showHistory("nope");
    expect($("#history-status").textContent).toMatch(/^기록 없음 \(HTTP 404\)/);

    await choose("ui-conf", await wavFile("known-recipient.wav"));
    await app.submit();
    await choose("ui-conf", await wavFile("missing-recipient.wav"));
    await app.submit();
    expect($("#status").textContent).toMatch(/^thread_id 충돌 \(HTTP 409\)/);

    await choose("boom-ui", await wavFile("known-recipient.wav"));
    await app.submit();
    expect($("#status").textContent).toMatch(/^서버 오류 \(HTTP 500\)/);

    await choose("ui-big", oversizedWav());
    await app.submit();
    expect($("#status").textContent).toBe("파일 크기 초과 (HTTP 413): The audio limit is 10 MiB.");

    await choose("ui-nofile", null);
    await app.submit();
    expect($("#status").textContent).toBe("입력 오류: WAV 음성 파일을 선택하세요.");
    expect(root.dataset.phase).toBe("error");
  });

  it("keeps history lookup errors in the history section and clears them on recovery", async () => {
    await choose("history-known", await wavFile("known-recipient.wav"));
    await app.submit();
    await choose("history-known", await wavFile("missing-recipient.wav"));
    await app.submit();
    expect($("#status").textContent).toMatch(/^thread_id 충돌 \(HTTP 409\)/);

    await app.showHistory("history-absent");
    expect($("#history-status").textContent).toMatch(/^기록 없음 \(HTTP 404\)/);
    expect($("#status").textContent).toMatch(/^thread_id 충돌 \(HTTP 409\)/);
    await app.showHistory("history-known");
    expect($("#history .card").textContent).toContain("모의 발송 완료");
    expect($("#history-status").textContent).toBe("");
    expect($("#status").textContent).toMatch(/^thread_id 충돌 \(HTTP 409\)/);
  });

  it("shows a limit-reached note on a below-threshold send (policy A)", async () => {
    await choose("review-ui", await wavFile("known-recipient.wav"));
    await app.submit();
    const card = $("#result .card");
    expect(card.dataset.status).toBe("simulated_sent");
    expect(card.querySelector(".limit-note")?.textContent).toContain("보완 2회 한도에 도달해 발송됨");
    expect(card.textContent).toContain("3 / 5");
    expect(card.textContent).toContain("2회");
  });

  it("clears the previous thread's history when a new submit fails", async () => {
    await choose("ui-clear-1", await wavFile("known-recipient.wav"));
    await app.submit();
    expect(root.querySelectorAll("#history .steps li").length).toBe(4);
    await choose("ui-clear-1", await wavFile("missing-recipient.wav"));
    await app.submit();
    expect($("#status").textContent).toMatch(/HTTP 409/);
    expect($("#history").textContent).toBe("");
    expect($("#result").textContent).toBe("");
  });

  it("thread_id inputs allow up to 128 characters like the API", () => {
    expect(($("#thread-id") as HTMLInputElement).maxLength).toBe(128);
    expect(($("#history-thread-id") as HTMLInputElement).maxLength).toBe(128);
  });

  it("preserves the next thread ID entered while an upload is pending", async () => {
    let finish!: () => void;
    const api = {
      ...fakeApi(),
      process: (threadId: string) => new Promise<ReturnType<typeof fakeResult>>((resolve) => {
        finish = () => resolve(fakeResult(threadId));
      }),
    };
    const raceApp = new App(root, new VoiceMailService(api), () => "generated-next");
    await choose("first-recording", await wavFile("known-recipient.wav"));
    const upload = raceApp.submit();
    (root.querySelector<HTMLInputElement>("#thread-id")!).value = "next-recording";
    finish();
    await upload;
    expect(root.querySelector<HTMLInputElement>("#thread-id")!.value).toBe("next-recording");
  });

  it("ignores a stale history response that arrives after a newer upload's history", async () => {
    const result = fakeResult;
    let releaseA: (() => void) | undefined;
    let failA: ((e: Error) => void) | undefined;
    const api = {
      ...fakeApi(),
      process: async (threadId: string) => result(threadId),
      history: (threadId: string) => {
        const h = { threadId, result: result(threadId), steps: [{ name: `step-${threadId}` }] };
        if (threadId === "old-a") return new Promise<typeof h>((res, rej) => { releaseA = () => res(h); failA = rej; });
        return Promise.resolve(h);
      },
    };
    const raceApp = new App(root, new VoiceMailService(api), () => "next");
    const staleLookup = raceApp.showHistory("old-a");
    await choose("new-b", await wavFile("known-recipient.wav"));
    await raceApp.submit();
    expect($("#history").textContent).toContain("step-new-b");
    releaseA!();
    await staleLookup;
    expect($("#history").textContent).toContain("step-new-b");
    expect($("#history").textContent).not.toContain("step-old-a");

    const staleFail = raceApp.showHistory("old-a");
    await raceApp.showHistory("new-b");
    failA!(new Error("late failure"));
    await staleFail;
    expect($("#history-status").textContent).toBe("");
    expect($("#history").textContent).toContain("step-new-b");
    expect(root.dataset.phase).toBe("done");
  });

  it("keeps a manual lookup B when an earlier upload A finishes later (A8.2)", async () => {
    let releaseA: (() => void) | undefined;
    const historyCalls: string[] = [];
    const api = {
      ...fakeApi(),
      process: (threadId: string) =>
        new Promise<ReturnType<typeof fakeResult>>((res) => { releaseA = () => res(fakeResult(threadId)); }),
      history: async (threadId: string) => {
        historyCalls.push(threadId);
        return { threadId, result: fakeResult(threadId), steps: [{ name: `step-${threadId}` }] };
      },
    };
    const raceApp = new App(root, new VoiceMailService(api), () => "next");
    await choose("upload-a", await wavFile("known-recipient.wav"));
    const upload = raceApp.submit();
    ($("#history-thread-id") as HTMLInputElement).value = "manual-b";
    await raceApp.showHistory("manual-b");
    expect($("#history").textContent).toContain("step-manual-b");
    releaseA!();
    await upload;
    expect($("#result .card").textContent).toContain("upload-a");
    expect(root.dataset.phase).toBe("done");
    expect(($("#history-thread-id") as HTMLInputElement).value).toBe("manual-b");
    expect($("#history").textContent).toContain("step-manual-b");
    expect($("#history").textContent).not.toContain("step-upload-a");
    expect($("#history-status").textContent).toBe("");
    expect(historyCalls).toEqual(["manual-b"]);
  });

  it("keeps a manual lookup error for B when an earlier upload A finishes later (A8.2)", async () => {
    let releaseA: (() => void) | undefined;
    const historyCalls: string[] = [];
    const api = {
      ...fakeApi(),
      process: (threadId: string) =>
        new Promise<ReturnType<typeof fakeResult>>((res) => { releaseA = () => res(fakeResult(threadId)); }),
      history: async (threadId: string): Promise<never> => {
        historyCalls.push(threadId);
        throw new ApiError("not_found", "no run", 404, "thread_not_found");
      },
    };
    const raceApp = new App(root, new VoiceMailService(api), () => "next");
    await choose("upload-a", await wavFile("known-recipient.wav"));
    const upload = raceApp.submit();
    ($("#history-thread-id") as HTMLInputElement).value = "manual-b";
    await raceApp.showHistory("manual-b");
    releaseA!();
    await upload;
    expect($("#status").textContent).toContain("처리 완료");
    expect($("#history-status").textContent).toBe("기록 없음 (HTTP 404): no run");
    expect(($("#history-thread-id") as HTMLInputElement).value).toBe("manual-b");
    expect(historyCalls).toEqual(["manual-b"]);
  });

  it("a new lookup clears the previous lookup's error at once, not the upload error (N1)", async () => {
    let releaseB: (() => void) | undefined;
    const api = {
      ...fakeApi(),
      process: async (): Promise<never> => {
        throw new ApiError("conflict", "different audio", 409, "thread_conflict");
      },
      history: (threadId: string) => {
        if (threadId === "absent-a") return Promise.reject(new ApiError("not_found", "no run", 404, "thread_not_found"));
        const h = { threadId, result: fakeResult(threadId), steps: [{ name: `step-${threadId}` }] };
        return new Promise<typeof h>((res) => { releaseB = () => res(h); });
      },
    };
    const n1 = new App(root, new VoiceMailService(api), () => "next");
    await choose("conflict-x", await wavFile("known-recipient.wav"));
    await n1.submit();
    expect($("#status").textContent).toMatch(/^thread_id 충돌 \(HTTP 409\)/);
    await n1.showHistory("absent-a");
    expect($("#history-status").textContent).toMatch(/^기록 없음 \(HTTP 404\)/);

    const lookupB = n1.showHistory("valid-b");
    expect($("#history-status").textContent).toBe("");
    expect($("#history").textContent).toBe("이력을 불러오는 중…");
    expect($("#status").textContent).toMatch(/^thread_id 충돌 \(HTTP 409\)/);
    releaseB!();
    await lookupB;
    expect($("#history").textContent).toContain("step-valid-b");
    expect($("#history-status").textContent).toBe("");
    expect($("#status").textContent).toMatch(/^thread_id 충돌 \(HTTP 409\)/);
  });

  it("a new upload clears an earlier history error and shows its own history", async () => {
    await app.showHistory("never-looked-up");
    expect($("#history-status").textContent).toMatch(/^기록 없음 \(HTTP 404\)/);
    await choose("ui-after-error", await wavFile("known-recipient.wav"));
    await app.submit();
    expect($("#history-status").textContent).toBe("");
    expect(($("#history-thread-id") as HTMLInputElement).value).toBe("ui-after-error");
    expect($("#history").textContent).toContain("thread ui-after-error");
  });

  it("shows the demo banner when the backend reports demo audio mode", async () => {
    const demo = new App(root, new VoiceMailService(new HttpVoiceMailApi(mock.baseUrl)), () => "d");
    await demo.ready;
    expect($("#demo-banner").textContent).toContain("데모 모드");
    expect($("#demo-banner").textContent).toContain("실제로 분석한 결과가 아닙니다");
    expect(root.querySelector("#mode-unknown")).toBeNull();
  });

  it("shows no banner when the backend confirms gemini", async () => {
    const live = new App(root, new VoiceMailService({ ...fakeApi(), config: async () => ({ audioMode: "gemini" }) }));
    await live.ready;
    expect(root.querySelector("#demo-banner")).toBeNull();
    expect(root.querySelector("#mode-unknown")).toBeNull();
  });

  it.each([
    ["unavailable", async () => { throw new ApiError("network", "down"); }],
    ["invalid", async () => ({ audioMode: "fake" })],
  ])("says the audio mode could not be confirmed when config is %s", async (_label, config) => {
    const unknown = new App(root, new VoiceMailService({ ...fakeApi(), config }));
    await unknown.ready;
    expect(root.querySelector("#demo-banner")).toBeNull();
    expect($("#mode-unknown").textContent).toContain("음성 모드를 확인할 수 없습니다");
  });

  it("gives retry-later feedback for 429 and 503 and does not retry", async () => {
    let posts = 0;
    const counting: typeof fetch = (input, init) => {
      if (init?.method === "POST") posts += 1;
      return fetch(input, init);
    };
    const limitedApp = new App(root, new VoiceMailService(new HttpVoiceMailApi(mock.baseUrl, counting)), () => "n");
    await choose("ratelimit-ui", await wavFile("known-recipient.wav"));
    await limitedApp.submit();
    expect($("#status").textContent).toMatch(/^요청 한도 초과 \(HTTP 429\)/);
    expect($("#status").textContent).toContain("잠시 후 다시 시도하세요");
    expect(posts).toBe(1);

    await choose("unavailable-ui", await wavFile("known-recipient.wav"));
    await limitedApp.submit();
    expect($("#status").textContent).toMatch(/^모델 일시 사용 불가 \(HTTP 503\)/);
    expect($("#status").textContent).toContain("잠시 후 다시 시도하세요");
    expect(posts).toBe(2);
    expect(root.dataset.phase).toBe("error");
  });

  it("renders server strings as text, not HTML", async () => {
    const evil = new App(
      root,
      new VoiceMailService({
        ...fakeApi(),
        process: async () => { throw new Error("unused"); },
        history: async (threadId) => ({
          threadId,
          steps: [{ name: "<img src=x onerror=alert(1)>" }],
          result: {
            threadId, status: "needs_review", stopReason: "quality_not_met", recipientName: null,
            recipientEmail: null, subject: "<b>s</b>", body: "<script>x</script>", dueDate: null,
            score: 2, feedback: null, revisionCount: 2, contactChange: null,
          },
        }),
      }),
    );
    await evil.showHistory("x1");
    expect(root.querySelector("#history img, #history script, #history b")).toBeNull();
    expect($("#history").textContent).toContain("<script>x</script>");
  });
});
