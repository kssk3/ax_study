import { constants } from "node:fs";
import { mkdtemp, open, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { InvalidAudioInput } from "../../../application/InvalidAudioInput.js";
import type { AudioSource } from "../../../application/ports.js";

export const maxAudioBytes = 10 * 1024 * 1024;

export class AudioTooLarge extends Error {}

export async function readFixture(fixtureDirectory: string, filePath: unknown): Promise<Buffer> {
  if (
    typeof filePath !== "string" || filePath.length === 0 || filePath.length > 1024 ||
    filePath.includes("\0") || isAbsolute(filePath) || filePath.split(/[\\/]/).includes("..")
  ) {
    throw new InvalidAudioInput("file_path must identify a WAV file relative to the fixture directory.");
  }

  const root = await realpath(fixtureDirectory);
  let path: string;
  try {
    path = await realpath(resolve(root, filePath));
  } catch {
    throw new InvalidAudioInput("The requested audio fixture does not exist.");
  }
  const fromRoot = relative(root, path);
  if (!fromRoot || isAbsolute(fromRoot) || fromRoot === ".." || fromRoot.startsWith(`..${sep}`)) {
    throw new InvalidAudioInput("file_path must remain within the fixture directory.");
  }

  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const metadata = await file.stat();
    if (!metadata.isFile()) throw new InvalidAudioInput("The requested fixture must be a regular file.");
    if (metadata.size > maxAudioBytes) throw new AudioTooLarge();
    const bytes = Buffer.alloc(metadata.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (bytesRead === 0) throw new InvalidAudioInput("The fixture changed while it was being read.");
      offset += bytesRead;
    }
    return bytes;
  } finally {
    await file.close();
  }
}

export function validateWave(bytes: Buffer): void {
  if (bytes.length > maxAudioBytes) throw new AudioTooLarge();
  if (bytes.length < 12 || bytes.toString("latin1", 0, 4) !== "RIFF" || bytes.toString("latin1", 8, 12) !== "WAVE") {
    throw new InvalidAudioInput("audio must contain a RIFF/WAVE file.");
  }

  const end = bytes.readUInt32LE(4) + 8;
  if (end !== bytes.length) throw new InvalidAudioInput("The WAV file length does not match its header.");

  let hasFormat = false;
  let pcmFrameBytes: number | null = null;
  const dataChunkSizes: number[] = [];
  let offset = 12;
  while (offset + 8 <= end) {
    const chunkName = bytes.toString("latin1", offset, offset + 4);
    const chunkSize = bytes.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;
    const next = dataOffset + chunkSize + (chunkSize % 2);
    if (next > end) break;
    if (chunkName === "fmt " && chunkSize >= 16) {
      const channels = bytes.readUInt16LE(dataOffset + 2);
      const sampleRate = bytes.readUInt32LE(dataOffset + 4);
      hasFormat = channels > 0 && sampleRate > 0;
      pcmFrameBytes = null;
      if (bytes.readUInt16LE(dataOffset) === 1) {
        const byteRate = bytes.readUInt32LE(dataOffset + 8);
        const blockAlign = bytes.readUInt16LE(dataOffset + 12);
        const bitsPerSample = bytes.readUInt16LE(dataOffset + 14);
        if (bitsPerSample === 0 || blockAlign !== channels * Math.ceil(bitsPerSample / 8) ||
            byteRate !== sampleRate * blockAlign) {
          throw new InvalidAudioInput("The PCM WAV format fields are inconsistent.");
        }
        pcmFrameBytes = blockAlign;
      }
    }
    if (chunkName === "data" && chunkSize > 0) dataChunkSizes.push(chunkSize);
    offset = next;
  }

  if (!hasFormat || dataChunkSizes.length === 0 || offset !== end) {
    throw new InvalidAudioInput("The WAV file is missing valid format or audio data.");
  }
  const frameSize = pcmFrameBytes;
  if (frameSize !== null && dataChunkSizes.some((size) => size % frameSize !== 0)) {
    throw new InvalidAudioInput("The PCM WAV data contains an incomplete audio frame.");
  }
}

export async function useTemporaryAudio<T>(bytes: Buffer, consume: (audio: AudioSource) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), "voice-mail-audio-"));
  try {
    const path = join(directory, "memo.wav");
    await writeFile(path, bytes, { mode: 0o600 });
    return await consume({ uri: pathToFileURL(path).href, mimeType: "audio/wav" });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
