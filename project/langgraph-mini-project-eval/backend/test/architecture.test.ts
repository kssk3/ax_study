import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") ? [p] : [];
  });
}

function imports(file: string): string[] {
  const src = readFileSync(file, "utf8");
  return [...src.matchAll(/(?:import|export)[^"']*?from\s+["']([^"']+)["']/g)].map((m) => m[1]!);
}

function violations(layer: string, forbidden: (spec: string) => boolean): string[] {
  return files(join(SRC, layer)).flatMap((f) =>
    imports(f).filter(forbidden).map((spec) => `${relative(SRC, f)} → ${spec}`),
  );
}

const external = (spec: string) => !spec.startsWith(".");

describe("hexagonal dependency direction", () => {
  it("domain imports nothing external and nothing from outer layers", () => {
    expect(violations("domain", (s) => external(s) || /application|adapters|bootstrap/.test(s))).toEqual([]);
  });

  it("application imports only domain and its own files", () => {
    expect(violations("application", (s) => external(s) || /adapters|bootstrap/.test(s))).toEqual([]);
  });

  it("adapters never import bootstrap", () => {
    expect(violations("adapters", (s) => /bootstrap/.test(s))).toEqual([]);
  });
});
