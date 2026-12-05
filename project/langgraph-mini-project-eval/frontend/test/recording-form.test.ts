// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type AudioRecorder, type Recording } from "../src/application/ports.js";
import { FieldErrors, VoiceMailService } from "../src/application/VoiceMailService.js";
import { composeMemo } from "../src/domain/MemoForm.js";
import { encodeWav, formatDuration, resample } from "../src/domain/Wav.js";
import { App } from "../src/ui/App.js";

function sent(threadId: string) {
  return {
    threadId, status: "simulated_sent" as const, stopReason: null, recipientName: "서지아",
    recipientEmail: "jia.seo@example.com", subject: "s", body: "b", dueDate: null,
    score: 4, feedback: null, revisionCount: 0, contactChange: null,
  };
}

function fakeApi() {
  return {
    config: async () => ({ audioMode: "gemini" }) as { audioMode: unknown },
    process: vi.fn(async (threadId: string, _audio: Blob, _name: string) => sent(threadId)),
    processText: vi.fn(async (threadId: string, _text: string) => sent(threadId)),
    clarify: async (threadId: string) => sent(threadId),
    history: async (threadId: string) => ({ threadId, result: sent(threadId), steps: [] }),
  };
}

/** One second of a 440 Hz tone at 48 kHz, like a laptop microphone. */
function tone(seconds = 1, rate = 48_000): Recording {
  const samples = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < samples.length; i++) samples[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / rate);
  return { samples, sampleRate: rate };
}

function fakeRecorder(take: Recording = tone()) {
  return {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => take),
    cancel: vi.fn(),
  } satisfies AudioRecorder;
}

const text = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));

describe("WAV encoding", () => {
  it("writes a 16 kHz 16-bit mono RIFF/WAVE header with the right sizes", () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 0.5]), 16_000);
    const view = new DataView(wav.buffer);
    expect(text(wav, 0, 4)).toBe("RIFF");
    expect(text(wav, 8, 16)).toBe("WAVEfmt ");
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(28, true)).toBe(32_000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(text(wav, 36, 40)).toBe("data");
    expect(view.getUint32(40, true)).toBe(8);
    expect(wav.length).toBe(52);
    expect([1, 2, 3].map((i) => view.getInt16(44 + i * 2, true))).toEqual([32767, -32768, 16383]);
  });

  it("resamples 48 kHz to 16 kHz and formats durations", () => {
    expect(resample(new Float32Array(48_000), 48_000, 16_000).length).toBe(16_000);
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65.9)).toBe("1:05");
  });
});

describe("item form memo", () => {
  it("requires recipient name and request, validates email and date", () => {
    const r = composeMemo({ recipientName: " ", recipientEmail: "bad", request: "", dueDate: "2026-02-30" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(["dueDate", "recipientEmail", "recipientName", "request"]);
  });

  it("composes the sentence form the backend extracts", () => {
    expect(composeMemo({
      recipientName: "테스트", recipientEmail: "test123@test.org", request: "회의 자료를 공유해 주세요.", dueDate: "2026-12-04",
    })).toEqual({ ok: true, text: "테스트(test123@test.org) 님께 2026년 12월 4일까지 회의 자료를 공유해 주세요." });
    expect(composeMemo({ recipientName: "서지아 님", recipientEmail: "", request: "검토해 주세요", dueDate: "" }))
      .toEqual({ ok: true, text: "서지아 님께 검토해 주세요" });
  });
});

describe("recording use case", () => {
  it("sends the take as a 16 kHz WAV named after the time", async () => {
    const api = fakeApi();
    await new VoiceMailService(api).submitRecording("rec-1", tone(), new Date("2026-12-05T01:02:03Z"));
    const [id, blob, name] = api.process.mock.calls[0]!;
    expect(id).toBe("rec-1");
    expect(name).toBe("recording-20261205T010203.wav");
    const wav = new Uint8Array(await blob.arrayBuffer());
    expect(text(wav, 0, 4)).toBe("RIFF");
    expect(new DataView(wav.buffer).getUint32(24, true)).toBe(16_000);
    expect(wav.length).toBe(44 + 16_000 * 2);
  });

  it("rejects a missing or too-short take before calling the backend", async () => {
    const api = fakeApi();
    const service = new VoiceMailService(api);
    await expect(service.submitRecording("rec-2", null)).rejects.toThrow("먼저 녹음 버튼");
    await expect(service.submitRecording("rec-2", tone(0.2))).rejects.toThrow("너무 짧습니다");
    expect(api.process).not.toHaveBeenCalled();
  });

  it("item form errors carry per-field messages", async () => {
    const api = fakeApi();
    const error = await new VoiceMailService(api)
      .submitFields("f-1", { recipientName: "", recipientEmail: "", request: "", dueDate: "" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FieldErrors);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as FieldErrors).fields.recipientName).toBe("받는 사람 이름을 입력하세요.");
    expect(api.processText).not.toHaveBeenCalled();
  });
});

describe("upload form UI: recording and item entry", () => {
  let root: HTMLElement;
  const $ = (sel: string) => root.querySelector<HTMLElement>(sel)!;
  beforeEach(() => {
    document.body.innerHTML = '<main id="app"></main>';
    root = document.getElementById("app")!;
  });

  function select(mode: string) {
    const radio = root.querySelector<HTMLInputElement>(`input[name="input-mode"][value="${mode}"]`)!;
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
  }

  it("recording is the default: record, stop, then submit the take", async () => {
    const api = fakeApi();
    const recorder = fakeRecorder();
    const app = new App(root, new VoiceMailService(api), () => "rec-ui", recorder);
    await app.ready;
    expect(app.inputMode).toBe("record");
    expect($("#record-field").hidden).toBe(false);
    expect($("#audio-field").hidden).toBe(true);
    expect($("#record-field").textContent).toContain("필수 받는 사람 이름");

    await app.toggleRecording();
    expect(recorder.start).toHaveBeenCalledOnce();
    expect($("#record-toggle").textContent).toBe("■ 녹음 중지");
    expect($("#record-field").dataset.state).toBe("recording");

    await app.toggleRecording();
    expect(recorder.stop).toHaveBeenCalledOnce();
    expect($("#record-status").textContent).toContain("녹음 완료 (0:01)");
    expect($("#record-toggle").textContent).toBe("● 다시 녹음");

    await app.submit();
    expect(api.process).toHaveBeenCalledOnce();
    expect(api.process.mock.calls[0]![2]).toMatch(/^recording-\d{8}T\d{6}\.wav$/);
    expect($("#result .card").dataset.status).toBe("simulated_sent");
  });

  it("submitting while still recording stops first and sends the take", async () => {
    const api = fakeApi();
    const recorder = fakeRecorder();
    const app = new App(root, new VoiceMailService(api), () => "rec-ui2", recorder);
    await app.toggleRecording();
    await app.submit();
    expect(recorder.stop).toHaveBeenCalledOnce();
    expect(api.process).toHaveBeenCalledOnce();
  });

  it("without a take, submit explains what to do; a denied microphone shows the reason", async () => {
    const api = fakeApi();
    const recorder = fakeRecorder();
    recorder.start.mockRejectedValueOnce(new ApiError("invalid_input", "마이크 권한이 거부되었습니다."));
    const app = new App(root, new VoiceMailService(api), () => "rec-ui3", recorder);
    await app.submit();
    expect($("#status").textContent).toContain("먼저 녹음 버튼을 눌러");
    await app.toggleRecording();
    expect($("#record-status").textContent).toBe("마이크 권한이 거부되었습니다.");
    expect($("#record-toggle").textContent).toBe("● 녹음 시작");
  });

  it("no recorder: the record button is disabled with a hint", () => {
    new App(root, new VoiceMailService(fakeApi()), () => "x");
    expect(($("#record-toggle") as HTMLButtonElement).disabled).toBe(true);
    expect($("#record-status").textContent).toContain("녹음을 쓸 수 없습니다");
  });

  it("item form: marks missing required fields, then sends the composed memo", async () => {
    const api = fakeApi();
    const app = new App(root, new VoiceMailService(api), () => "form-ui", fakeRecorder());
    select("form");
    expect($("#form-field").hidden).toBe(false);
    expect($("#record-field").hidden).toBe(true);

    await app.submit();
    expect($('[data-error-for="recipientName"]').textContent).toBe("받는 사람 이름을 입력하세요.");
    expect($('[data-error-for="request"]').textContent).toBe("요청 내용을 입력하세요.");
    expect($('[name="recipientName"]').getAttribute("aria-invalid")).toBe("true");
    expect(api.processText).not.toHaveBeenCalled();

    ($('[name="recipientName"]') as HTMLInputElement).value = "테스트";
    ($('[name="recipientEmail"]') as HTMLInputElement).value = "test123@test.org";
    ($('[name="request"]') as HTMLTextAreaElement).value = "회의 자료를 공유해 주세요.";
    ($('[name="dueDate"]') as HTMLInputElement).value = "2026-12-04";
    await app.submit();
    expect(api.processText).toHaveBeenCalledWith(
      "form-ui", "테스트(test123@test.org) 님께 2026년 12월 4일까지 회의 자료를 공유해 주세요.",
    );
    expect($('[data-error-for="request"]').textContent).toBe("");
    expect($("#result .card").dataset.status).toBe("simulated_sent");
  });
});
