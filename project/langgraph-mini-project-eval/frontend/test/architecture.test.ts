import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") ? [p] : [];
  });
}

function violations(layer: string, bad: (spec: string) => boolean): string[] {
  return files(join(SRC, layer)).flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(/(?:import|export)[^"']*?from\s+["']([^"']+)["']/g)]
      .map((m) => m[1]!)
      .filter(bad)
      .map((s) => `${relative(SRC, f)} → ${s}`),
  );
}

const external = (s: string) => !s.startsWith(".");

describe("frontend module boundaries", () => {
  it("domain has no external or outer-layer imports", () => {
    expect(violations("domain", (s) => external(s) || /application|adapters|ui/.test(s))).toEqual([]);
  });
  it("application depends only on domain", () => {
    expect(violations("application", (s) => external(s) || /adapters|ui/.test(s))).toEqual([]);
  });
  it("ui does not reach into adapters; nothing imports backend or mcp", () => {
    expect(violations("ui", (s) => /adapters/.test(s))).toEqual([]);
    expect(violations(".", (s) => /backend|\/mcp/.test(s))).toEqual([]);
  });
});
