import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { createMockServer } from "../mock/server.js";

export const FIXTURES = join(import.meta.dirname, "..", "..", "evaluation", "fixtures");

export async function startMock(delayMs = 0) {
  const server = createMockServer({ delayMs });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

export async function wavFile(name: string): Promise<File> {
  const bytes = await readFile(join(FIXTURES, name));
  return new File([bytes], name, { type: "audio/wav" });
}

/** RIFF/WAVE header followed by zeros — just over the 10 MiB backend limit. */
export function oversizedWav(): File {
  const n = 10 * 1024 * 1024 + 1024;
  const bytes = new Uint8Array(n);
  const view = new DataView(bytes.buffer);
  bytes.set([82, 73, 70, 70]);
  view.setUint32(4, n - 8, true);
  bytes.set([87, 65, 86, 69], 8);
  return new File([bytes], "big.wav", { type: "audio/wav" });
}
