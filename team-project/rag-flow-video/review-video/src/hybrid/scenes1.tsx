import React from "react";
import { useCurrentFrame } from "remotion";
import { C, MONO, PHASE_COLORS, SANS, SERIF } from "../concept/theme";
import { Counter, OpLog, S, SceneFade, easeInOut, lin, seg } from "../concept/parts";
import { Badge, DistrictTag, FILL, Footer, Header, MarkedText, PHASES, RowCard, coverFade, mono, rowZ, slotY } from "./chrome";
import { D, POOL, Q, coverage, rankIn } from "./data";

// ============================================================ Intro
export const Intro: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  return (
    <SceneFade frames={frames}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 170,
          textAlign: "center",
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 84,
          lineHeight: 1.25,
          color: C.ink,
          opacity: seg(f, 0, 16),
        }}
      >
        단어 검색과 의미 검색을 섞고,
        <br />
        리랭커로 다시 줄 세우기
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 420,
          textAlign: "center",
          fontFamily: SANS,
          fontSize: 32,
          color: C.ink2,
          opacity: seg(f, 10, 26),
        }}
      >
        하이브리드 검색 (BM25 ∥ 벡터 → RRF) + 리랭커
      </div>
      {PHASES.map((name, i) => (
        <div
          key={name}
          style={{
            position: "absolute",
            left: 80 + i * 356,
            top: 540,
            width: 340,
            height: 76,
            boxSizing: "border-box",
            borderRadius: 38,
            background: PHASE_COLORS[i],
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            fontFamily: SANS,
            fontWeight: 600,
            fontSize: 28,
            color: C.ink,
            opacity: seg(f, 24 + i * 6, 40 + i * 6),
            transform: `translateY(${(1 - seg(f, 24 + i * 6, 40 + i * 6)) * 16}px)`,
          }}
        >
          <span style={mono(22, C.ink2)}>{i + 1}</span>
          {name}
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 330,
          right: 330,
          top: 700,
          padding: "22px 28px",
          borderRadius: 12,
          background: C.card,
          fontFamily: SANS,
          fontSize: 26,
          lineHeight: 1.6,
          color: C.ink2,
          textAlign: "center",
          opacity: seg(f, 60, 80),
        }}
      >
        개념 설명용 · 문장과 점수는 가상 예시입니다 (공식 문서 아님).
        <br />
        BM25 · 벡터 · RRF 점수는 실제 공식으로 계산했고, 리랭커 점수만 가상입니다.
      </div>
    </SceneFade>
  );
};

// ============================================================ 1. Candidate pool
const POOL_Y0 = 290;
const POOL_PITCH = 70;
const FILTER_AT = S(5);

export const Pool: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const all = D.chunks;
  const rowAt = (i: number) => S(1) + i * S(0.4);
  const shown = all.filter((_, i) => f >= rowAt(i)).length;
  const out = all.filter((c) => !c.inPool);
  const outAt = (k: number) => FILTER_AT + S(0.6) + k * S(0.8);
  const removed = out.filter((_, k) => f >= outAt(k)).length;

  let log = `question = "${Q.text}"   district = ${Q.district}`;
  if (shown > 0 && f < FILTER_AT) {
    const c = all[shown - 1];
    log = `load ${c.id} · ${c.district ?? "공통"} · "${c.text}"`;
  }
  if (f >= FILTER_AT)
    log = `scope(${Q.district}) = ${Q.district} 문서 + 공통 문서  →  다른 구 ${removed}개 제외`;
  if (f >= outAt(out.length - 1) + S(1))
    log = `pool = [${D.poolIds.join(", ")}]  (${D.poolIds.length}개)  → BM25와 벡터가 같은 풀을 검색`;

  return (
    <SceneFade frames={frames}>
      <Header phase={0} title="같은 후보 풀에서 출발한다" />
      <Counter value={String(f < FILTER_AT ? shown : all.length - removed)} label={f < FILTER_AT ? "불러온 청크" : "검색 후보 청크"} />

      <div
        style={{
          position: "absolute",
          left: 80,
          top: 200,
          height: 56,
          boxSizing: "border-box",
          padding: "0 22px",
          borderRadius: 10,
          border: `2px solid ${C.accent}`,
          background: C.accentSoft,
          display: "flex",
          alignItems: "center",
          gap: 18,
          opacity: seg(f, 0, 14),
        }}
      >
        <span style={mono(22, C.accent)}>질문</span>
        <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 28, color: C.ink }}>{Q.text}</span>
        <DistrictTag d={Q.district} />
      </div>
      <div style={{ position: "absolute", right: 80, top: 214, ...mono(20, C.muted), opacity: seg(f, 6, 20) }}>
        가상 예시 문장 (공식 문서 아님)
      </div>

      {all.map((c, i) => {
        const at = rowAt(i);
        if (f < at) return null;
        const p = seg(f, at, at + 12);
        const k = out.indexOf(c);
        const dimP = k >= 0 ? seg(f, outAt(k), outAt(k) + 12) : 0;
        const kept = c.inPool && f >= FILTER_AT;
        const y = POOL_Y0 + i * POOL_PITCH;
        return (
          <React.Fragment key={c.id}>
            <div
              style={{
                position: "absolute",
                left: 80,
                right: 80,
                top: y,
                height: 60,
                boxSizing: "border-box",
                borderRadius: 8,
                border: `1px solid ${C.line}`,
                background: "#ffffff",
                opacity: p * (1 - 0.65 * dimP),
                transform: `translateX(${(1 - p) * -60}px)`,
              }}
            />
            {kept && (
              <div
                style={{
                  position: "absolute",
                  left: 80,
                  top: y,
                  width: 8,
                  height: 60,
                  borderRadius: 4,
                  background: C.accent,
                  opacity: seg(f, FILTER_AT, FILTER_AT + 10),
                }}
              />
            )}
            <div style={{ position: "absolute", left: 104, top: y + 15, ...mono(24, C.ink), opacity: p * (1 - 0.65 * dimP) }}>{c.id}</div>
            <div style={{ position: "absolute", left: 170, top: y + 15, opacity: p * (1 - 0.65 * dimP) }}>
              <DistrictTag d={c.district} />
            </div>
            <div
              style={{
                position: "absolute",
                left: 320,
                top: y + 14,
                fontFamily: SANS,
                fontSize: 24,
                color: C.ink,
                whiteSpace: "nowrap",
                opacity: p * (1 - 0.65 * dimP),
              }}
            >
              {c.text}
            </div>
            {k >= 0 && dimP > 0 && (
              <div style={{ position: "absolute", right: 104, top: y + 16, ...mono(22, C.accent), fontWeight: 700, opacity: dimP }}>
                검색 범위 밖 ({c.district})
              </div>
            )}
          </React.Fragment>
        );
      })}

      {f >= outAt(out.length - 1) + S(1) && (
        <div
          style={{
            position: "absolute",
            left: 80,
            top: POOL_Y0 + D.chunks.length * POOL_PITCH + 6,
            fontFamily: SANS,
            fontSize: 26,
            color: C.ink2,
            opacity: seg(f, outAt(out.length - 1) + S(1), outAt(out.length - 1) + S(1.6)),
          }}
        >
          <b style={{ color: C.ink }}>{D.poolIds.length}개 후보</b>를 BM25와 벡터 검색기가 <b style={{ color: C.ink }}>각자</b> 채점하고, 둘 다 상위{" "}
          {D.depth}개만 돌려준다 (depth {D.depth}).
        </div>
      )}
      <OpLog text={log} />
      <Footer />
    </SceneFade>
  );
};

// ============================================================ 2. BM25 ∥ vector
const COL_X = [80, 980];
const COL_W = 860;
const ROW_Y0 = 344;
const ROW_PITCH = 88;
const SCORE_START = S(1.6);
const SCORE_PER_ROW = S(1.6);
const SORT_START = S(12);
const SORT_END = S(14);
const CALLOUT_AT = S(16);

export const Search: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const rowStart = (i: number) => SCORE_START + i * SCORE_PER_ROW;
  const scored = POOL.filter((_, i) => f >= rowStart(i) + 12).length;
  const active = POOL.findIndex((_, i) => f >= rowStart(i) && f < rowStart(i) + SCORE_PER_ROW);
  const sortP = easeInOut(lin(f, SORT_START, SORT_END));
  const ranked = f >= SORT_END;
  const tokensFade = 1 - seg(f, CALLOUT_AT - 10, CALLOUT_AT);

  const bTop = D.bm25.order[0];
  const vTop = D.vector.order[0];

  let log = `query → BM25 토큰 ${Q.bm25Tokens.length}개  ||  글자 조각 ${Q.grams.length}개   (같은 질문, 같은 후보 풀)`;
  if (f >= SCORE_START && f < SORT_START) {
    const i = active >= 0 ? active : POOL.length - 1;
    const c = POOL[i];
    const b = D.bm25.byId[c.id];
    const v = D.vector.byId[c.id];
    log = `${c.id}:  BM25 = ${b.score.toFixed(4)}   ||   cos(q, ${c.id}) = ${v.cosine.toFixed(4)}  (겹친 글자 조각 ${v.shared.length}개)`;
  }
  if (f >= SORT_START)
    log = `bm25.invoke(q)[:${D.depth}] = [${D.bm25.order.slice(0, D.depth).join(", ")}]   ||   vector.invoke(q)[:${D.depth}] = [${D.vector.order
      .slice(0, D.depth)
      .join(", ")}]`;

  const column = (side: 0 | 1) => {
    const x0 = COL_X[side];
    const order = side === 0 ? D.bm25.order : D.vector.order;
    const ys = POOL.map((c, i) => slotY(ROW_Y0, ROW_PITCH, i, order.indexOf(c.id), sortP));
    const zs = POOL.map((c, i) => rowZ(i, order.indexOf(c.id)));
    return POOL.map((c, i) => {
      const r = order.indexOf(c.id); // 0-based full rank
      const y = ys[i];
      const start = rowStart(i);
      const p = seg(f, start, start + 12);
      const isActive = active === i && f < SORT_START;
      const cut = ranked && r >= D.depth;
      const dim = cut ? 0.4 : 1;
      const isTop = ranked && r === 0;
      const b = D.bm25.byId[c.id];
      const v = D.vector.byId[c.id];
      const mark =
        side === 0
          ? (() => {
              // highlight whole words whose BM25 token is one of the query tokens
              const m = new Array<boolean>(c.text.length).fill(false);
              let pos = 0;
              for (const w of c.text.split(" ")) {
                if (Q.bm25Tokens.includes(w.normalize("NFKC").toLowerCase())) for (let k = 0; k < w.length; k++) m[pos + k] = true;
                pos += w.length + 1;
              }
              return m;
            })()
          : coverage(c.text, v.shared.map((s) => s.gram));
      const hits = b.terms.filter((t) => t.score > 0);
      return (
        <RowCard
          key={`${side}-${c.id}`}
          x={x0}
          y={y}
          w={COL_W}
          h={80}
          z={rowZ(i, r)}
          bg={isTop ? FILL.chosen : cut ? FILL.dim : FILL.card}
          borderColor={isActive || isTop ? C.accent : C.line}
          borderWidth={isActive || isTop ? 3 : 1}
          opacity={seg(f, S(0.8), S(1.4))}
          contentOpacity={dim * coverFade(ys, zs, i, 80)}
        >
          {ranked && <Badge x={12} y={8} n={r + 1} on={r < D.depth} opacity={seg(f, SORT_END, SORT_END + 10)} size={34} />}
          <div style={{ position: "absolute", left: 56, top: 9, ...mono(24, isActive ? C.accent : C.ink) }}>{c.id}</div>
          <div style={{ position: "absolute", left: 108, top: 8, whiteSpace: "nowrap" }}>
            <MarkedText
              text={c.text}
              mark={mark}
              color={side === 0 ? PHASE_COLORS[0] : PHASE_COLORS[2]}
              progress={f >= start ? lin(f, start, start + 14) : 0}
              style={{ fontSize: 22, color: C.ink }}
            />
          </div>
          {f >= start && (
            <div
              style={{
                position: "absolute",
                left: 108,
                top: 44,
                width: COL_W - 120,
                height: 30,
                display: "flex",
                alignItems: "center",
                gap: 14,
                whiteSpace: "nowrap",
                opacity: p,
                ...mono(20, C.ink2),
              }}
            >
              {side === 0 ? (
                <span>
                  {hits.length === 0 ? "일치 단어 없음" : hits.map((t) => `${t.term} ${t.score.toFixed(4)}`).join(" + ")}
                  {" = "}
                  <b style={{ color: C.ink }}>{b.score.toFixed(4)}</b>
                </span>
              ) : (
                <>
                  <span>
                    겹친 조각 {v.shared.length}개 · cos <b style={{ color: C.ink }}>{v.cosine.toFixed(4)}</b>
                  </span>
                  <span style={{ position: "relative", width: 260, height: 12, borderRadius: 6, background: C.line }}>
                    <span
                      style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        height: 12,
                        width: 260 * v.cosine * p,
                        borderRadius: 6,
                        background: isTop ? C.accent : PHASE_COLORS[2],
                      }}
                    />
                  </span>
                </>
              )}
              {cut && <span style={{ color: C.accent, fontWeight: 700 }}>· {D.depth}위 밖 → 반환 안 됨</span>}
            </div>
          )}
        </RowCard>
      );
    });
  };

  return (
    <SceneFade frames={frames}>
      <Header phase={1} title="두 검색기가 같은 후보를 따로 채점한다" />
      <Counter value={`${scored}/${POOL.length}`} label="채점한 청크 (양쪽 동시)" />

      {/* column heads */}
      {[0, 1].map((side) => (
        <div
          key={side}
          style={{
            position: "absolute",
            left: COL_X[side],
            top: 196,
            display: "flex",
            alignItems: "center",
            gap: 12,
            ...mono(22, C.ink),
            fontWeight: 700,
            opacity: seg(f, 0, 12),
          }}
        >
          <span style={{ width: 14, height: 14, borderRadius: 7, background: side === 0 ? PHASE_COLORS[0] : PHASE_COLORS[2] }} />
          {side === 0 ? "BM25 · 단어(어절)가 그대로 겹치나" : "벡터 · 글자 2~3-gram TF-IDF 코사인"}
        </div>
      ))}
      {/* query as each retriever sees it */}
      <div style={{ position: "absolute", left: COL_X[0], top: 238, width: COL_W, display: "flex", flexWrap: "wrap", gap: 8, opacity: seg(f, 6, 18) * tokensFade }}>
        {Q.bm25Tokens.map((t) => (
          <span key={t} style={{ padding: "2px 10px", borderRadius: 6, background: PHASE_COLORS[0], fontFamily: SANS, fontSize: 24, color: C.ink }}>
            {t}
          </span>
        ))}
        <span style={{ ...mono(20, C.muted), alignSelf: "center" }}>← 질문의 BM25 토큰</span>
      </div>
      <div style={{ position: "absolute", left: COL_X[1], top: 238, width: COL_W, display: "flex", flexWrap: "wrap", gap: 6, opacity: seg(f, 6, 18) * tokensFade }}>
        {Q.grams.map((g) => (
          <span key={g} style={{ padding: "1px 7px", borderRadius: 6, background: PHASE_COLORS[2], fontFamily: SANS, fontSize: 21, color: C.ink }}>
            {g}
          </span>
        ))}
      </div>
      <div style={{ position: "absolute", left: COL_X[0], top: 290, ...mono(20, C.muted), opacity: seg(f, 10, 22) * tokensFade }}>
        BM25Okapi (k1 {D.bm25.params.k1}, b {D.bm25.params.b}) · 단어별 idf 가중 점수의 합
      </div>
      <div style={{ position: "absolute", left: COL_X[1], top: 290, ...mono(20, C.muted), opacity: seg(f, 10, 22) * tokensFade }}>
        질문의 글자 조각 중 색인 어휘에 있는 {Q.grams.length}개 (나머지는 0)
      </div>

      {f >= CALLOUT_AT - 10 && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: 196,
            boxSizing: "border-box",
            padding: "16px 26px",
            borderRadius: 10,
            background: C.card,
            fontFamily: SANS,
            fontSize: 25,
            lineHeight: 1.55,
            color: C.ink2,
            opacity: seg(f, CALLOUT_AT - 4, CALLOUT_AT + 10),
          }}
        >
          <b style={{ color: C.ink }}>
            BM25 1위는 {bTop}, 벡터 1위는 {vTop}
          </b>{" "}
          — 두 검색기의 순위가 엇갈린다.
          <br />
          {vTop}의 "종이팩에"는 질문의 "종이팩은"과 다른 단어라 BM25는 점수를 주지 않지만, 벡터는 "종이팩" 글자 조각이 겹쳐 점수를 준다.
        </div>
      )}

      {column(0)}
      {column(1)}
      <OpLog text={log} />
      <Footer />
    </SceneFade>
  );
};
