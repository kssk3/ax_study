import raw from "./data.generated.json";

// Typed view of data.generated.json (built by scripts/build_hybrid_data.py).
// BM25 = real rank_bm25.BM25Okapi, vector = character 2-3-gram TF-IDF cosine (re-implemented),
// RRF = 0.5/0.5, c=60. Reranker scores are an illustrative rule-based stand-in.
export type ChunkInfo = { id: string; district: string | null; text: string; inPool: boolean };
export type Term = { term: string; tf: number; idf: number; score: number };
export type Bm25Row = { score: number; terms: Term[]; tokens: string[] };
export type VecRow = { cosine: number; shared: { gram: string; part: number }[]; grams: number };
export type RrfRow = {
  bm25Rank: number | null;
  vecRank: number | null;
  bm25Part: number;
  vecPart: number;
  score: number;
};
export type Check = { key: string; label: string; weight: number; ok: boolean; matched: string | null };
export type RerankRow = { checks: Check[]; score: number };

export const D = raw as unknown as {
  question: { text: string; district: string; bm25Tokens: string[]; grams: string[] };
  chunks: ChunkInfo[];
  poolIds: string[];
  depth: number;
  bm25: {
    params: { k1: number; b: number; epsilon: number; avgdl: number };
    byId: Record<string, Bm25Row>;
    order: string[];
  };
  vector: { byId: Record<string, VecRow>; order: string[]; vocab: number };
  rrf: {
    weights: { bm25: number; vector: number };
    c: number;
    byId: Record<string, RrfRow>;
    order: string[];
    fused: string[];
  };
  rerank: { byId: Record<string, RerankRow>; order: string[]; topK: number; relationSpan: number };
  prompt: { lines: string[]; tokenCount: number; cumTokens: number[] };
  crossCheck: string;
};

export const Q = D.question;
export const chunk = (id: string) => D.chunks.find((c) => c.id === id)!;
export const POOL = D.poolIds.map(chunk);
export const TOPK = D.rerank.topK;
export const FINAL = D.rerank.order.slice(0, TOPK);

/** 1-based rank of id in a list, or null when the list (cut at depth) does not contain it. */
export const rankIn = (order: string[], id: string, depth = order.length) => {
  const i = order.slice(0, depth).indexOf(id);
  return i < 0 ? null : i + 1;
};

/** Characters of `text` covered by any of `grams` (substring occurrences). */
export const coverage = (text: string, grams: string[]) => {
  const mark = new Array<boolean>(text.length).fill(false);
  for (const g of grams) {
    let at = text.indexOf(g);
    while (at >= 0) {
      for (let k = at; k < at + g.length; k++) mark[k] = true;
      at = text.indexOf(g, at + 1);
    }
  }
  return mark;
};

export const districtLabel = (d: string | null) => (d === null ? "공통" : d);
