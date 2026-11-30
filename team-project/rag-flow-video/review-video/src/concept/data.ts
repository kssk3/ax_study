import raw from "./data.generated.json";

// Typed view of data.generated.json (built by scripts/build_concept_data.py).
// Token ids are real tiktoken cl100k_base output; vectors are illustrative (see the script).
export type Tok = { id: number; hex: string; emits: string; partial: boolean };
export type Chunk = {
  id: string;
  text: string;
  tokens: Tok[];
  tokenCount: number;
  pooled: number[];
  vector: number[];
  tokenVectors: number[][] | null;
};
export type Score = { id: string; dot: number; cosine: number; distance: number };

export const DATA = raw as unknown as {
  encoding: string;
  tiktokenVersion: string;
  dim: number;
  topK: number;
  chunks: Chunk[];
  query: {
    text: string;
    tokens: Tok[];
    tokenCount: number;
    tokenVectors: number[][];
    pooled: number[];
    vector: number[];
  };
  scores: Score[];
  ranking: string[];
  prompt: { text: string; lines: string[]; tokenCount: number; cumTokens: number[] };
};

export const DIM = DATA.dim;
export const C1 = DATA.chunks[0];
export const Q = DATA.query;
export const scoreOf = (id: string) => DATA.scores.find((s) => s.id === id)!;

/** Characters the tokens have completed so far (for highlighting the source sentence). */
export const emittedChars = (tokens: Tok[], count: number) =>
  tokens.slice(0, count).reduce((n, t) => n + t.emits.length, 0);

export const norm = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
