import { ApiError, type AudioRecorder, type Recording } from "../../application/ports.js";

/**
 * Microphone capture with getUserMedia + Web Audio. MediaRecorder would give
 * WebM/Opus, but the backend accepts WAV only, so raw PCM is collected here
 * and encoded to WAV by the service.
 */
export class BrowserAudioRecorder implements AudioRecorder {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private node: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];

  async start(): Promise<void> {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new ApiError("invalid_input", "이 브라우저는 마이크 녹음을 지원하지 않습니다. localhost 또는 https 주소로 열었는지 확인하세요.");
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      throw new ApiError(
        "invalid_input",
        name === "NotAllowedError"
          ? "마이크 권한이 거부되었습니다. 주소창의 마이크 설정에서 허용한 뒤 다시 누르세요."
          : name === "NotFoundError"
            ? "사용할 수 있는 마이크가 없습니다."
            : `마이크를 열 수 없습니다. (${name || String(error)})`,
      );
    }
    this.chunks = [];
    this.context = new AudioContext();
    const source = this.context.createMediaStreamSource(this.stream);
    this.node = this.context.createScriptProcessor(4096, 1, 1);
    this.node.onaudioprocess = (event) => {
      this.chunks.push(new Float32Array(event.inputBuffer.getChannelData(0)));
    };
    source.connect(this.node);
    // ScriptProcessor only runs while connected to the destination; its output stays silent.
    this.node.connect(this.context.destination);
  }

  async stop(): Promise<Recording> {
    const sampleRate = this.context?.sampleRate ?? 48_000;
    const length = this.chunks.reduce((n, c) => n + c.length, 0);
    const samples = new Float32Array(length);
    let offset = 0;
    for (const chunk of this.chunks) {
      samples.set(chunk, offset);
      offset += chunk.length;
    }
    await this.release();
    return { samples, sampleRate };
  }

  cancel(): void {
    void this.release();
  }

  private async release(): Promise<void> {
    if (this.node) this.node.onaudioprocess = null;
    this.node?.disconnect();
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    const context = this.context;
    this.node = null;
    this.stream = null;
    this.context = null;
    this.chunks = [];
    await context?.close().catch(() => undefined);
  }
}
