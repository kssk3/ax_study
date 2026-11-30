import React from "react";
import { useCurrentFrame } from "remotion";
import { C, MONO, PHASE_COLORS, SANS, SERIF } from "../concept/theme";
import { Counter, OpLog, S, SceneFade, easeInOut, lin, seg } from "../concept/parts";
import { Badge, FILL, Footer, Header, PHASES, RowCard, coverFade, mono, rowZ, slotY } from "./chrome";
import { D, FINAL, Q, TOPK, chunk, rankIn } from "./data";

const f7 = (x: number) => x.toFixed(7);

// ============================================================ 3. RRF fusion
const T_X = 480; // table left
const T_Y0 = 290;
const T_PITCH = 84;
const LIST_Y0 = T_Y0;
const F_START = S(2);
const F_PER_ROW = S(1.9);
const F_SORT = S(14);
const F_SORT_END = S(16);
const F_NOTE = S(16.6);

export const Fuse: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const rows = D.poolIds; // neutral start order = pool order
  const rrf = D.rrf;
  const finalRank = (id: string) => rrf.order.indexOf(id);
  const start = (i: number) => F_START + i * F_PER_ROW;
  const done = rows.filter((_, i) => f >= start(i) + 40).length;
  const active = rows.findIndex((_, i) => f >= start(i) && f < start(i) + F_PER_ROW);
  const activeId = active >= 0 && f < F_SORT ? rows[active] : null;
  const sortP = easeInOut(lin(f, F_SORT, F_SORT_END));
  const ranked = f >= F_SORT_END;
  const maxScore = rrf.byId[rrf.order[0]].score;
  const cWeight = rrf.weights;

  const part = (rank: number | null, w: number) => (rank === null ? 0 : w / (rank + rrf.c));
  let log = `rrf(d) = ${cWeight.bm25} / (BM25 순위 + ${rrf.c}) + ${cWeight.vector} / (벡터 순위 + ${rrf.c})   · 순위는 1부터, 목록에 없으면 0`;
  if (activeId) {
    const e = rrf.byId[activeId];
    log = `${activeId}: ${e.bm25Rank === null ? "0" : `${cWeight.bm25}/(${e.bm25Rank}+${rrf.c})`} + ${
      e.vecRank === null ? "0" : `${cWeight.vector}/(${e.vecRank}+${rrf.c})`
    } = ${f7(e.bm25Part)} + ${f7(e.vecPart)} = ${f7(e.score)}`;
  }
  if (f >= F_SORT)
    log = `EnsembleRetriever(retrievers=[vector, bm25], weights=[0.5, 0.5], c=60) → [${rrf.fused.join(", ")}]  (k=${D.depth})`;

  const top = rrf.order[0];
  const second = rrf.order[1];

  return (
    <SceneFade frames={frames}>
      <Header phase={2} title="두 순위표를 RRF로 하나로 합친다" />
      <Counter value={`${done}/${rows.length}`} label="합산한 청크" />

      <div
        style={{
          position: "absolute",
          left: 80,
          right: 80,
          top: 180,
          height: 48,
          boxSizing: "border-box",
          padding: "0 22px",
          borderRadius: 10,
          background: C.card,
          display: "flex",
          alignItems: "center",
          gap: 24,
          opacity: seg(f, 0, 14),
          whiteSpace: "nowrap",
        }}
      >
        <span style={{ ...mono(24, C.ink), fontWeight: 700 }}>RRF(d) = Σ 가중치 / (순위 + c)</span>
        <span style={mono(22, C.ink2)}>
          가중치 BM25 {cWeight.bm25} · 벡터 {cWeight.vector}, c = {rrf.c}, 순위는 1부터 · 점수 값은 쓰지 않고 순위만 쓴다
        </span>
      </div>

      {/* the two input rank lists */}
      {(["bm25", "vector"] as const).map((name, s) => {
        const order = name === "bm25" ? D.bm25.order : D.vector.order;
        const x = 80 + s * 180;
        return (
          <React.Fragment key={name}>
            <div style={{ position: "absolute", left: x, top: 246, ...mono(22, C.ink), fontWeight: 700, opacity: seg(f, 0, 12) }}>
              {name === "bm25" ? "BM25" : "벡터"}
            </div>
            {order.slice(0, D.depth).map((id, r) => {
              const hot = id === activeId;
              return (
                <div
                  key={id}
                  style={{
                    position: "absolute",
                    left: x,
                    top: LIST_Y0 + r * T_PITCH + 8,
                    width: 160,
                    height: 60,
                    boxSizing: "border-box",
                    borderRadius: 8,
                    border: `${hot ? 3 : 1}px solid ${hot ? C.accent : C.line}`,
                    background: name === "bm25" ? PHASE_COLORS[0] : PHASE_COLORS[2],
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    paddingLeft: 14,
                    opacity: seg(f, 4 + r * 3, 16 + r * 3),
                  }}
                >
                  <span style={mono(22, C.ink2)}>{r + 1}위</span>
                  <span style={{ ...mono(26, C.ink), fontWeight: 700 }}>{id}</span>
                </div>
              );
            })}
          </React.Fragment>
        );
      })}

      {/* table head */}
      <div style={{ position: "absolute", left: T_X + 60, top: 250, ...mono(20, C.muted), opacity: seg(f, 6, 18) }}>청크</div>
      <div style={{ position: "absolute", left: 1050, top: 250, ...mono(20, C.muted), opacity: seg(f, 6, 18) }}>BM25 몫</div>
      <div style={{ position: "absolute", left: 1300, top: 250, ...mono(20, C.muted), opacity: seg(f, 6, 18) }}>벡터 몫</div>
      <div style={{ position: "absolute", left: 1560, top: 250, ...mono(20, C.muted), opacity: seg(f, 6, 18) }}>RRF 합</div>

      {rows.map((id, i) => {
        const e = rrf.byId[id];
        const c = chunk(id);
        const r = finalRank(id);
        const ys = rows.map((rid, k) => slotY(T_Y0, T_PITCH, k, finalRank(rid), sortP));
        const zs = rows.map((rid, k) => rowZ(k, finalRank(rid)));
        const y = ys[i];
        const at = start(i);
        const show = seg(f, S(0.6) + i * 3, S(1.2) + i * 3);
        const pb = seg(f, at, at + 10);
        const pv = seg(f, at + 14, at + 24);
        const sumP = lin(f, at + 24, at + 40);
        const running = f < at + 12 ? 0 : f < at + 24 ? e.bm25Part : e.bm25Part + e.vecPart * Math.min(1, sumP * 1.0);
        const runShown = f >= at + 40 ? e.score : running;
        const isAct = id === activeId;
        const cut = ranked && r >= D.depth;
        const dim = cut ? 0.4 : 1;
        const isTop = ranked && r === 0;
        // cell x positions are relative to the card (table left = T_X)
        const cell = (rank: number | null, w: number, x: number, p: number) => (
          <div style={{ position: "absolute", left: x - T_X, top: 8, width: 240, opacity: p }}>
            <div style={mono(20, C.muted)}>{rank === null ? `${D.depth}위 밖 → 0` : `${w}/(${rank}+${rrf.c})`}</div>
            <div style={{ ...mono(24, rank === null ? C.muted : C.ink), marginTop: 2 }}>{f7(part(rank, w))}</div>
          </div>
        );
        return (
          <RowCard
            key={id}
            x={T_X}
            y={y}
            w={1840 - T_X}
            h={76}
            z={rowZ(i, r)}
            bg={isTop ? FILL.chosen : cut ? FILL.dim : FILL.card}
            borderColor={isAct || isTop ? C.accent : C.line}
            borderWidth={isAct || isTop ? 3 : 1}
            opacity={show}
            contentOpacity={dim * coverFade(ys, zs, i, 76)}
            overlay={
              cut ? (
                <div style={{ position: "absolute", left: 60, top: 48, ...mono(20, C.accent), fontWeight: 700, opacity: seg(f, F_SORT_END, F_SORT_END + 10) }}>
                  k={D.depth} 밖
                </div>
              ) : null
            }
          >
            {ranked && <Badge x={12} y={20} n={r + 1} on={r < D.depth} opacity={seg(f, F_SORT_END, F_SORT_END + 10)} />}
            <div style={{ position: "absolute", left: 60, top: 22, ...mono(26, isAct ? C.accent : C.ink), fontWeight: 700 }}>{id}</div>
            <div
              style={{
                position: "absolute",
                left: 120,
                top: 8,
                width: 420,
                height: 60,
                display: "flex",
                alignItems: "center",
                fontFamily: SANS,
                fontSize: 20,
                lineHeight: 1.3,
                color: C.ink2,
              }}
            >
              {c.text}
            </div>
            {f >= at && cell(e.bm25Rank, rrf.weights.bm25, 1050, pb)}
            {f >= at + 14 && cell(e.vecRank, rrf.weights.vector, 1300, pv)}
            {f >= at && (
              <>
                <div style={{ position: "absolute", left: 1560 - T_X, top: 10, ...mono(26, C.ink), fontWeight: 700 }}>{f7(runShown)}</div>
                <div style={{ position: "absolute", left: 1560 - T_X, top: 50, width: 260, height: 10, borderRadius: 5, background: C.line }} />
                <div
                  style={{
                    position: "absolute",
                    left: 1560 - T_X,
                    top: 50,
                    width: (260 * runShown) / maxScore,
                    height: 10,
                    borderRadius: 5,
                    background: isTop ? C.accent : PHASE_COLORS[2],
                  }}
                />
              </>
            )}
          </RowCard>
        );
      })}

      {f >= F_NOTE && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: 800,
            padding: "12px 24px",
            borderRadius: 10,
            background: C.card,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.5,
            color: C.ink2,
            opacity: seg(f, F_NOTE, F_NOTE + 16),
          }}
        >
          <b style={{ color: C.ink }}>
            {top} (BM25 {rrf.byId[top].bm25Rank}위 · 벡터 {rrf.byId[top].vecRank}위) {f7(rrf.byId[top].score)} &gt; {second} (BM25{" "}
            {rrf.byId[second].bm25Rank}위 · 벡터 {rrf.byId[second].vecRank}위) {f7(rrf.byId[second].score)}
          </b>
          {"  "}— 차이 {f7(rrf.byId[top].score - rrf.byId[second].score)}.
          <br />
          점수 값이 아니라 순위만 쓰므로 두 목록 모두에서 높은 청크가 위로 가고, 한 목록에만 있으면 절반만 받는다.
        </div>
      )}
      <OpLog text={log} />
      <Footer />
    </SceneFade>
  );
};

// ============================================================ 4. Reranker (concept)
const R_Y0 = 318;
const R_PITCH = 86;
const R_START = S(2.6);
const R_PER_ROW = S(1.7);
const R_SORT = S(12.2);
const R_SORT_END = S(14.2);
const R_NOTE = S(15);
const CHK_X = 760;
const CHK_W = 140;

export const Rerank: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const rows = D.rrf.fused;
  const rr = D.rerank;
  const newRank = (id: string) => rr.order.indexOf(id);
  const start = (i: number) => R_START + i * R_PER_ROW;
  const done = rows.filter((_, i) => f >= start(i) + 36).length;
  const active = rows.findIndex((_, i) => f >= start(i) && f < start(i) + R_PER_ROW);
  const activeId = active >= 0 && f < R_SORT ? rows[active] : null;
  const sortP = easeInOut(lin(f, R_SORT, R_SORT_END));
  const ranked = f >= R_SORT_END;
  const checks = rr.byId[rows[0]].checks;

  // the chunk that moves up the most, and the one that falls the most (computed)
  const moves = rows.map((id, i) => ({ id, from: i, to: newRank(id) }));
  const jumper = [...moves].sort((a, b) => b.from - b.to - (a.from - a.to))[0];
  const faller = [...moves].sort((a, b) => b.to - b.from - (a.to - a.from))[0];

  let log = `rerank(q, d) for d in [${rows.join(", ")}]  · 질문과 청크를 한 입력으로 읽어 쌍마다 점수 1개`;
  if (activeId) {
    const e = rr.byId[activeId];
    log = `score(q, ${activeId}) = ${e.checks.map((c) => (c.ok ? c.weight.toFixed(2) : "0")).join(" + ")} = ${e.score.toFixed(2)}   (가상 점수)`;
  }
  if (f >= R_SORT) log = `sort by rerank score → [${rr.order.join(", ")}]  → 상위 ${TOPK}개 [${FINAL.join(", ")}]`;

  return (
    <SceneFade frames={frames}>
      <Header phase={3} title="리랭커가 질문과 청크를 함께 읽고 다시 채점한다" />
      <Counter value={`${done}/${rows.length}`} label="채점한 (질문, 청크) 쌍" />

      {/* contrast: independent scoring vs pair scoring */}
      <div
        style={{
          position: "absolute",
          left: 80,
          right: 80,
          top: 184,
          height: 64,
          boxSizing: "border-box",
          padding: "0 22px",
          borderRadius: 10,
          background: C.card,
          display: "flex",
          alignItems: "center",
          gap: 18,
          fontFamily: SANS,
          fontSize: 23,
          color: C.ink2,
          opacity: seg(f, 0, 14),
          whiteSpace: "nowrap",
        }}
      >
        <span style={mono(20, C.muted)}>앞 단계</span>
        <Pill text="질문" /> <Pill text="청크" /> 따로 단어·벡터로 바꾼 뒤 비교
        <span style={{ width: 2, height: 34, background: C.line, margin: "0 10px" }} />
        <span style={mono(20, C.accent)}>리랭커</span>
        <Pill text="질문 ‖ 청크" on /> 한 쌍을 함께 읽고 관련도 1개 (cross-encoder 방식)
      </div>

      {/* table head */}
      <div style={{ position: "absolute", left: 150, top: 268, ...mono(20, C.muted), opacity: seg(f, 8, 20) }}>RRF 순위 · (질문, 청크) 쌍</div>
      {checks.map((c, k) => (
        <div
          key={c.key}
          style={{
            position: "absolute",
            left: CHK_X + k * CHK_W,
            top: 258,
            width: CHK_W - 8,
            textAlign: "center",
            fontFamily: SANS,
            fontSize: 20,
            lineHeight: 1.15,
            color: C.ink,
            opacity: seg(f, 8 + k * 2, 20 + k * 2),
          }}
        >
          {c.label}
          <div style={mono(20, C.muted)}>×{c.weight.toFixed(2)}</div>
        </div>
      ))}
      <div style={{ position: "absolute", left: 1480, top: 268, ...mono(20, C.muted), opacity: seg(f, 8, 20) }}>가상 점수</div>

      {rows.map((id, i) => {
        const e = rr.byId[id];
        const r = newRank(id);
        const ys = rows.map((rid, k) => slotY(R_Y0, R_PITCH, k, newRank(rid), sortP));
        // the row that ends at rank 1 is the point of this scene: keep it on top for the whole move
        const zs = rows.map((rid, k) => (newRank(rid) === 0 ? 100 : rowZ(k, newRank(rid))));
        const y = ys[i];
        const at = start(i);
        const show = seg(f, S(0.8) + i * 3, S(1.4) + i * 3);
        const isAct = id === activeId;
        const chosen = ranked && r < TOPK;
        const dim = ranked && !chosen ? 0.45 : 1;
        const shownChecks = Math.max(0, Math.min(e.checks.length, Math.floor((f - at) / 5) + 1));
        const partial = e.checks.slice(0, f >= at ? shownChecks : 0).reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
        const isJumper = ranked && id === jumper.id;
        const X0 = 80; // card left; children below use card-relative x
        return (
          <RowCard
            key={id}
            x={X0}
            y={y}
            w={1760}
            h={78}
            z={zs[i]}
            bg={chosen ? FILL.chosen : ranked ? FILL.dim : FILL.card}
            borderColor={isAct || chosen ? C.accent : C.line}
            borderWidth={isAct || chosen ? 3 : 1}
            opacity={show}
            contentOpacity={dim * coverFade(ys, zs, i, 78)}
            overlay={
              isJumper ? (
                <div style={{ position: "absolute", left: 1580 - X0, top: 48, ...mono(20, C.accent), fontWeight: 700, opacity: seg(f, R_SORT_END, R_SORT_END + 12) }}>
                  RRF {jumper.from + 1}위 → {jumper.to + 1}위
                </div>
              ) : null
            }
          >
            <Badge x={94 - X0} y={21} n={i + 1} on={false} />
            {ranked && (
              <>
                <div style={{ position: "absolute", left: 134 - X0, top: 24, ...mono(22, C.muted), opacity: seg(f, R_SORT_END, R_SORT_END + 10) }}>→</div>
                <Badge x={160 - X0} y={21} n={r + 1} on={chosen} opacity={seg(f, R_SORT_END, R_SORT_END + 10)} />
              </>
            )}
            <div style={{ position: "absolute", left: 210 - X0, top: 22, ...mono(26, isAct ? C.accent : C.ink), fontWeight: 700 }}>{id}</div>
            <div
              style={{
                position: "absolute",
                left: 270 - X0,
                top: 8,
                width: 470,
                height: 62,
                display: "flex",
                alignItems: "center",
                fontFamily: SANS,
                fontSize: 21,
                lineHeight: 1.3,
                color: C.ink,
              }}
            >
              {chunk(id).text}
            </div>
            {e.checks.map((c, k) =>
              f >= at + k * 5 ? (
                <div
                  key={c.key}
                  style={{
                    position: "absolute",
                    left: CHK_X - X0 + k * CHK_W + (CHK_W - 8) / 2 - 26,
                    top: 13,
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    boxSizing: "border-box",
                    background: c.ok ? PHASE_COLORS[3] : "transparent",
                    border: c.ok ? "none" : `2px dashed ${C.line}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    ...mono(26, c.ok ? C.ink : C.muted),
                    fontWeight: 700,
                    opacity: seg(f, at + k * 5, at + k * 5 + 8),
                  }}
                >
                  {c.ok ? "✓" : "–"}
                </div>
              ) : null,
            )}
            {f >= at && (
              <>
                <div style={{ position: "absolute", left: 1480 - X0, top: 12, ...mono(30, C.ink), fontWeight: 700 }}>{partial.toFixed(2)}</div>
                <div style={{ position: "absolute", left: 1580 - X0, top: 30, width: 240, height: 12, borderRadius: 6, background: C.line }} />
                <div
                  style={{
                    position: "absolute",
                    left: 1580 - X0,
                    top: 30,
                    width: 240 * partial,
                    height: 12,
                    borderRadius: 6,
                    background: chosen ? C.accent : PHASE_COLORS[3],
                  }}
                />
              </>
            )}
          </RowCard>
        );
      })}

      {f >= R_NOTE && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: R_Y0 + rows.length * R_PITCH + 8,
            padding: "12px 24px",
            borderRadius: 10,
            background: C.card,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.5,
            color: C.ink2,
            opacity: seg(f, R_NOTE, R_NOTE + 16),
          }}
        >
          <b style={{ color: C.ink }}>
            {faller.id}는 질문의 "음식물이 묻은"을 그대로 담아 RRF {faller.from + 1}위였지만 대상이 종이팩이 아니다. 리랭커는 쌍을 함께 읽어, 조건이
            종이팩을 꾸미는 {jumper.id}을 {jumper.to + 1}위로 올린다.
          </b>
          <br />
          <span style={mono(20, C.accent)}>가상 점수 (리랭커 모델 미정)</span> · 실제 모델이 아니라 위 다섯 항목 가중합으로 만든 설명용 대역이다.
        </div>
      )}
      <OpLog text={log} />
      <Footer />
    </SceneFade>
  );
};

const Pill: React.FC<{ text: string; on?: boolean }> = ({ text, on = false }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      height: 36,
      padding: "0 12px",
      borderRadius: 8,
      border: `2px solid ${on ? C.accent : C.muted}`,
      background: on ? C.accentSoft : "#ffffff",
      fontFamily: SANS,
      fontWeight: 600,
      fontSize: 21,
      color: C.ink,
    }}
  >
    {text}
  </span>
);

// ============================================================ 5. Final evidence → prompt
export const PromptScene: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const P = D.prompt;
  const lineAt = (i: number) => S(1.4) + i * S(1.7);
  const shown = P.lines.filter((_, i) => f >= lineAt(i)).length;
  const prevCum = (i: number) => (i === 0 ? 0 : P.cumTokens[i - 1]);
  let total = 0;
  P.lines.forEach((_, i) => {
    if (f >= lineAt(i)) total = Math.round(prevCum(i) + (P.cumTokens[i] - prevCum(i)) * lin(f, lineAt(i), lineAt(i) + 20));
  });
  const kind = (i: number) => (i === 0 ? "지시문" : i === P.lines.length - 1 ? "질문" : `근거 ${i}`);
  const log =
    shown === 0
      ? `top-${TOPK} = [${FINAL.join(", ")}]  → prompt = 지시문 + 근거 + 질문`
      : `prompt += ${kind(shown - 1)}  → 누적 ${P.cumTokens[shown - 1]} 토큰 (tiktoken cl100k_base)`;

  return (
    <SceneFade frames={frames}>
      <Header phase={4} title="리랭커 상위 근거만 프롬프트에 들어간다" />
      <Counter value={String(total)} label="프롬프트 토큰" />

      <div
        style={{
          position: "absolute",
          left: 80,
          top: 220,
          width: 1180,
          height: 560,
          boxSizing: "border-box",
          borderRadius: 12,
          border: `2px solid ${C.line}`,
          background: "#ffffff",
          opacity: seg(f, 0, 14),
        }}
      >
        <div style={{ position: "absolute", left: 24, top: 14, ...mono(20, C.muted) }}>prompt</div>
      </div>
      {P.lines.map((line, i) => {
        const at = lineAt(i);
        if (f < at) return null;
        const p = seg(f, at, at + 16);
        const ev = i > 0 && i < P.lines.length - 1;
        const cid = ev ? FINAL[i - 1] : null;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 108,
              top: 270 + i * 120,
              width: 1124,
              height: 100,
              boxSizing: "border-box",
              borderRadius: 8,
              background: ev ? C.accentSoft : C.card,
              border: ev ? `2px solid ${C.accent}` : "none",
              opacity: p,
              transform: `translateX(${(1 - p) * (ev ? 140 : 0)}px)`,
              padding: "10px 20px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 4,
            }}
          >
            <div style={{ fontFamily: SANS, fontSize: 26, color: C.ink, whiteSpace: "nowrap" }}>{line}</div>
            {cid && (
              <div style={mono(20, C.ink2)}>
                ← {cid} · 리랭커 {D.rerank.byId[cid].score.toFixed(2)} (가상) · RRF {rankIn(D.rrf.order, cid)}위 · BM25 {rankIn(D.bm25.order, cid, D.depth) ?? "–"}위 · 벡터{" "}
                {rankIn(D.vector.order, cid, D.depth) ?? "–"}위
              </div>
            )}
          </div>
        );
      })}

      {/* the reranked candidates: top-k go in, the rest stay out */}
      <div style={{ position: "absolute", left: 1320, top: 226, ...mono(20, C.muted), opacity: seg(f, 4, 16) }}>리랭커 순위 (후보 {D.rerank.order.length}개)</div>
      {D.rerank.order.map((id, r) => {
        const inP = r < TOPK;
        return (
          <div
            key={id}
            style={{
              position: "absolute",
              left: 1320,
              top: 266 + r * 92,
              width: 520,
              height: 78,
              boxSizing: "border-box",
              borderRadius: 8,
              border: `${inP ? 3 : 1}px solid ${inP ? C.accent : C.line}`,
              background: inP ? C.accentSoft : "#ffffff",
              display: "flex",
              alignItems: "center",
              gap: 14,
              paddingLeft: 14,
              opacity: seg(f, 4 + r * 3, 16 + r * 3) * (inP ? 1 : 0.5),
            }}
          >
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                background: inP ? C.accent : "transparent",
                border: inP ? "none" : `2px solid ${C.muted}`,
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                ...mono(21, inP ? "#fff" : C.ink2),
                fontWeight: 700,
              }}
            >
              {r + 1}
            </span>
            <span style={{ ...mono(26, C.ink), fontWeight: 700 }}>{id}</span>
            <span style={mono(22, C.ink2)}>{D.rerank.byId[id].score.toFixed(2)}</span>
            <span style={{ ...mono(22, inP ? C.accent : C.muted), fontWeight: inP ? 700 : 400 }}>{inP ? "→ 프롬프트" : "제외"}</span>
          </div>
        );
      })}

      {f >= S(8.4) && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: 806,
            padding: "12px 24px",
            borderRadius: 10,
            background: C.card,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.5,
            color: C.ink2,
            opacity: seg(f, S(8.4), S(9)),
          }}
        >
          모델은 후보 {D.poolIds.length}개 전체가 아니라 <b style={{ color: C.ink }}>상위 {TOPK}개 근거만</b> 읽고 답한다. 그래서 1등 자리에 어떤 청크가
          오는지가 답변 품질을 좌우한다.
        </div>
      )}
      <OpLog text={log} />
      <Footer />
    </SceneFade>
  );
};

// ============================================================ Outro
export const Outro: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const b0 = D.bm25.order[0];
  const v0 = D.vector.order[0];
  const r0 = D.rrf.order[0];
  const r1 = D.rrf.order[1];
  const k0 = D.rerank.order[0];
  const recap = [
    `청크 ${D.chunks.length}개 → ${Q.district} + 공통 범위 ${D.poolIds.length}개`,
    `BM25 1위 ${b0} (${D.bm25.byId[b0].score.toFixed(4)}) · 벡터 1위 ${v0} (cos ${D.vector.byId[v0].cosine.toFixed(4)})`,
    `${r0} ${f7(D.rrf.byId[r0].score)} > ${r1} ${f7(D.rrf.byId[r1].score)}  (0.5/(순위+60) 합)`,
    `${k0}: RRF ${rankIn(D.rrf.order, k0)}위 → 1위 (가상 점수 ${D.rerank.byId[k0].score.toFixed(2)})`,
    `${FINAL.join(", ")} + 질문 = 프롬프트 ${D.prompt.tokenCount}토큰`,
  ];
  return (
    <SceneFade frames={frames}>
      <div style={{ position: "absolute", left: 80, top: 56, fontFamily: SERIF, fontWeight: 700, fontSize: 56, color: C.ink, opacity: seg(f, 0, 14) }}>
        한 줄 요약
      </div>
      {recap.map((text, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 80,
            top: 158 + i * 72,
            height: 58,
            display: "flex",
            alignItems: "center",
            gap: 22,
            opacity: seg(f, 8 + i * 8, 24 + i * 8),
            transform: `translateX(${(1 - seg(f, 8 + i * 8, 24 + i * 8)) * 30}px)`,
          }}
        >
          <span
            style={{
              width: 260,
              height: 50,
              borderRadius: 25,
              background: PHASE_COLORS[i],
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: SANS,
              fontWeight: 600,
              fontSize: 24,
              color: C.ink,
            }}
          >
            {i + 1} {PHASES[i]}
          </span>
          <span style={{ fontFamily: i === 2 ? MONO : SANS, fontSize: i === 2 ? 26 : 29, color: C.ink }}>{text}</span>
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 80,
          right: 80,
          top: 540,
          padding: "22px 32px",
          borderRadius: 12,
          background: C.card,
          fontFamily: SANS,
          fontSize: 27,
          lineHeight: 1.6,
          color: C.ink2,
          opacity: seg(f, 56, 80),
        }}
      >
        <div style={{ ...mono(22, C.accent), fontWeight: 700, marginBottom: 6 }}>프로젝트 현재 상태</div>
        · <b style={{ color: C.ink }}>A 벡터 검색</b>: 구현됨 (src/retrieval/search.py, 로컬 JSON 색인 코사인)
        <br />· <b style={{ color: C.ink }}>B BM25 + 벡터</b>: 평가 실험 코드에만 있음 (가중치 0.5/0.5, c=60, 실험의 벡터는 글자 TF-IDF)
        <br />· <b style={{ color: C.ink }}>C 리랭커</b>: 미구현 · 모델 미정
        <br />· 영상의 문장과 점수는 가상 예시 (리랭커 점수는 규칙 기반 대역)
      </div>
      <Footer text="개념 설명용 영상 · 참고 코드: src/retrieval/search.py, src/evaluation/answer_experiments/retrieval.py, docs/problem.md" />
    </SceneFade>
  );
};
