import React from "react";
import { useCurrentFrame } from "remotion";
import { C, MONO, PHASE_COLORS, SANS, SERIF } from "./theme";
import { C1, DATA, DIM, Q, scoreOf } from "./data";
import {
  Cell,
  Counter,
  Disclaimer,
  Header,
  OpLog,
  PHASE_NAMES,
  S,
  SceneFade,
  TokenChip,
  easeInOut,
  fmt,
  lin,
  seg,
} from "./parts";

const DISCLAIMER =
  "개념 설명용 · 문장과 벡터 값은 가상 예시 · 토큰 id는 tiktoken(cl100k_base)으로 계산한 실제 값";

// vector cell grid shared by the store and search scenes (columns line up vertically)
const VX0 = 900;
const VW = 32;
const VGAP = 2;
const vx = (k: number) => VX0 + k * (VW + VGAP);
const mono = (s: number, color: string = C.ink2): React.CSSProperties => ({
  fontFamily: MONO,
  fontSize: s,
  color,
});

// ============================================================ 3. Store (PGVector)
export const Store: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const rows = DATA.chunks;
  const rowAt = (i: number) => S(1.4) + i * S(1.5);
  const shown = rows.filter((_, i) => f >= rowAt(i)).length;
  const last = Math.max(0, shown - 1);
  const lastRow = rows[last];
  const log =
    shown === 0
      ? "CREATE TABLE chunks (id text, content text, embedding vector(16));"
      : `INSERT INTO chunks VALUES ('${lastRow.id}', '${lastRow.text.slice(0, 12)}…', '[${lastRow.vector
          .slice(0, 4)
          .map((x) => x.toFixed(2))
          .join(",")},…]');`;

  return (
    <SceneFade frames={frames}>
      <Header phase={2} title="청크와 벡터를 PGVector 행으로 저장한다" />
      <Counter value={`${shown}/${rows.length}`} label="저장된 행" />

      <div
        style={{
          position: "absolute",
          left: 80,
          right: 80,
          top: 226,
          height: 56,
          borderRadius: 10,
          background: C.card,
          display: "flex",
          alignItems: "center",
          padding: "0 22px",
          gap: 24,
          opacity: seg(f, 0, 14),
          ...mono(22),
        }}
      >
        <span style={{ color: C.muted }}>PGVector = Postgres + vector 확장</span>
        <span>CREATE TABLE chunks (id text, content text, embedding vector({DIM}));</span>
      </div>

      <div style={{ position: "absolute", left: 100, top: 308, ...mono(18, C.muted), opacity: seg(f, 6, 20) }}>id</div>
      <div style={{ position: "absolute", left: 190, top: 308, ...mono(18, C.muted), opacity: seg(f, 6, 20) }}>content</div>
      <div style={{ position: "absolute", left: VX0, top: 308, ...mono(18, C.muted), opacity: seg(f, 6, 20) }}>
        embedding vector({DIM})
      </div>
      <div style={{ position: "absolute", left: 1500, top: 308, ...mono(18, C.muted), opacity: seg(f, 6, 20) }}>토큰</div>

      {rows.map((row, i) => {
        const at = rowAt(i);
        if (f < at) return null;
        const p = seg(f, at, at + 16);
        const fresh = f < at + 30;
        const y = 340 + i * 88;
        return (
          <React.Fragment key={row.id}>
            <div
              style={{
                position: "absolute",
                left: 80,
                right: 80,
                top: y,
                height: 76,
                boxSizing: "border-box",
                borderRadius: 8,
                border: `${fresh ? 3 : 1}px solid ${fresh ? C.accent : C.line}`,
                background: fresh ? C.accentSoft : "#ffffff",
                opacity: p,
                transform: `translateX(${(1 - p) * -70}px)`,
              }}
            />
            <div style={{ position: "absolute", left: 100, top: y + 24, ...mono(26, C.ink), opacity: p }}>{row.id}</div>
            <div
              style={{
                position: "absolute",
                left: 190,
                top: y + 22,
                width: 690,
                fontFamily: SANS,
                fontSize: 24,
                color: C.ink,
                whiteSpace: "nowrap",
                opacity: p,
              }}
            >
              {row.text}
            </div>
            {row.vector.map((v, k) => (
              <Cell
                key={k}
                x={vx(k)}
                y={y + 22}
                w={VW}
                h={32}
                v={v}
                range={0.5}
                opacity={seg(f, at + k, at + k + 10)}
              />
            ))}
            <div style={{ position: "absolute", left: 1500, top: y + 24, ...mono(24, C.ink2), opacity: p }}>
              {row.tokenCount}
            </div>
          </React.Fragment>
        );
      })}

      {f >= S(9) && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: 800,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.6,
            color: C.ink2,
            opacity: seg(f, S(9), S(9.8)),
          }}
        >
          행이 수만 개로 늘면 벡터 컬럼에 <b style={{ color: C.ink }}>HNSW 인덱스</b>를 만들어 근사 최근접 탐색으로 속도를 얻는다.
          <br />
          <span style={mono(22, C.ink)}>CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops);</span>
        </div>
      )}
      <OpLog text={log} />
      <Disclaimer text={DISCLAIMER} />
    </SceneFade>
  );
};

// ============================================================ 4. Search
const ROW_Y0 = 430;
const ROW_PITCH = 78;
const QV_Y = 358;
const CMP_START = S(5.8);
const CMP_PER_ROW = S(1.7);
const SORT_START = S(14.8);
const SORT_END = S(16.8);

export const Search: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const rows = DATA.chunks;
  const rank = (id: string) => DATA.ranking.indexOf(id);

  // dot-product progress for row r: number of dimensions accumulated (0..DIM) and the running sum
  const rowStart = (r: number) => CMP_START + r * CMP_PER_ROW;
  const dimsDone = (r: number) => Math.max(0, Math.min(DIM, Math.floor((f - rowStart(r)) / 2)));
  const runningSum = (r: number) => {
    const d = rows[r].vector;
    let s = 0;
    for (let k = 0; k < dimsDone(r); k++) s += Q.vector[k] * d[k];
    return s;
  };
  const finished = (r: number) => f >= rowStart(r) + DIM * 2 + 6;
  const doneCount = rows.filter((_, r) => finished(r)).length;
  const activeRow = rows.findIndex((_, r) => f >= rowStart(r) && !finished(r));

  const sortP = easeInOut(lin(f, SORT_START, SORT_END));
  const yOf = (r: number) => {
    const from = r;
    const to = rank(rows[r].id);
    return ROW_Y0 + (from + (to - from) * sortP) * ROW_PITCH;
  };
  const showRank = f >= S(17);

  let log = `query = "${Q.text}"`;
  if (f >= S(3.4) && f < CMP_START) log = `embed(query) → 질문 벡터 (${DIM}차원)`;
  if (f >= CMP_START && f < SORT_START) {
    const r = activeRow >= 0 ? activeRow : Math.max(0, doneCount - 1);
    const k = dimsDone(r);
    log =
      k < DIM
        ? `q · ${rows[r].id} = Σ q[d]×${rows[r].id}[d]   (d = ${k}/${DIM})  누적 ${fmt(runningSum(r), 3)}`
        : `${rows[r].id}: 코사인 유사도 ${fmt(scoreOf(rows[r].id).cosine, 3)} → 거리 ${fmt(scoreOf(rows[r].id).distance, 3)}  (벡터 길이가 모두 1이라 내적 = 코사인)`;
  }
  if (f >= SORT_START)
    log = `SELECT id, content FROM chunks ORDER BY embedding <=> $q LIMIT ${DATA.topK};   -- <=> = 코사인 거리`;

  return (
    <SceneFade frames={frames}>
      <Header phase={3} title="질문 벡터와 가까운 행을 찾는다" />
      <Counter value={`${doneCount}/${rows.length}`} label="비교한 행" />

      {/* query */}
      <div
        style={{
          position: "absolute",
          left: 80,
          top: 218,
          height: 44,
          boxSizing: "border-box",
          padding: "0 20px",
          borderRadius: 8,
          border: `2px solid ${C.accent}`,
          background: C.accentSoft,
          display: "flex",
          alignItems: "center",
          gap: 16,
          opacity: seg(f, 0, 14),
        }}
      >
        <span style={mono(20, C.accent)}>질문</span>
        <span style={{ fontFamily: SANS, fontWeight: 600, fontSize: 26, color: C.ink }}>{Q.text}</span>
      </div>
      {Q.tokens.map((t, i) => {
        const at = S(0.8) + i * 3;
        if (f < at) return null;
        return <TokenChip key={i} x={80 + i * 50} y={282} w={46} h={44} token={t} compact opacity={seg(f, at, at + 8)} />;
      })}
      {f >= S(3.4) && (
        <div style={{ position: "absolute", left: 1400, top: 290, ...mono(20, C.muted), opacity: seg(f, S(3.4), S(3.9)) }}>
          → 임베딩 → 평균 → 정규화
        </div>
      )}
      <div style={{ position: "absolute", left: 600, top: QV_Y + 4, width: 280, textAlign: "right", ...mono(20, C.accent), opacity: seg(f, S(3.5), S(4)) }}>
        질문 벡터
      </div>
      {Q.vector.map((v, k) => {
        const at = S(3.6) + k * 2;
        if (f < at) return null;
        const activeK = activeRow >= 0 ? dimsDone(activeRow) : -1;
        return (
          <Cell
            key={k}
            x={vx(k)}
            y={QV_Y}
            w={VW}
            h={32}
            v={v}
            range={0.5}
            opacity={seg(f, at, at + 8)}
            outline={f >= CMP_START && f < SORT_START && activeRow >= 0 && k === Math.min(DIM - 1, activeK)}
          />
        );
      })}

      {/* stored rows */}
      {rows.map((row, r) => {
        const y = yOf(r);
        const active = activeRow === r;
        const p = seg(f, S(5.2), S(5.8));
        const dim = showRank && rank(row.id) >= DATA.topK ? 0.35 : 1;
        const sc = scoreOf(row.id);
        const fin = finished(r);
        const k = dimsDone(r);
        const barP = seg(f, rowStart(r) + DIM * 2, rowStart(r) + DIM * 2 + 14);
        const top = showRank && rank(row.id) < DATA.topK;
        return (
          <React.Fragment key={row.id}>
            {f >= S(5.2) && (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: 80,
                    right: 80,
                    top: y,
                    height: 70,
                    boxSizing: "border-box",
                    borderRadius: 8,
                    border: `${active || top ? 3 : 1}px solid ${active || top ? C.accent : C.line}`,
                    background: top ? C.accentSoft : "#ffffff",
                    opacity: p * dim,
                  }}
                />
                {top && (
                  <div
                    style={{
                      position: "absolute",
                      left: 92,
                      top: y + 17,
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      background: C.accent,
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      ...mono(22, "#fff"),
                      fontWeight: 700,
                      opacity: seg(f, S(17), S(17.5)),
                    }}
                  >
                    {rank(row.id) + 1}
                  </div>
                )}
                <div style={{ position: "absolute", left: 138, top: y + 20, ...mono(26, active ? C.accent : C.ink), opacity: p * dim }}>
                  {row.id}
                </div>
                <div style={{ position: "absolute", left: 200, top: y + 20, width: 680, fontFamily: SANS, fontSize: 22, color: C.ink, whiteSpace: "nowrap", opacity: p * dim }}>
                  {row.text}
                </div>
                {row.vector.map((v, kk) => (
                  <Cell key={kk} x={vx(kk)} y={y + 19} w={VW} h={32} v={v} range={0.5} opacity={p * dim} outline={active && kk === Math.min(DIM - 1, k)} />
                ))}
                <div style={{ position: "absolute", left: 1462, top: y + 20, width: 150, ...mono(26, fin ? C.ink : C.muted), opacity: p * dim }}>
                  {f >= rowStart(r) ? (fin ? fmt(sc.cosine, 3) : fmt(runningSum(r), 3)) : "—"}
                </div>
                <div style={{ position: "absolute", left: 1620, top: y + 29, width: 200, height: 12, borderRadius: 6, background: C.line, opacity: p * dim }} />
                {fin && (
                  <div
                    style={{
                      position: "absolute",
                      left: 1620,
                      top: y + 29,
                      width: ((sc.cosine + 1) / 2) * 200 * barP,
                      height: 12,
                      borderRadius: 6,
                      background: top ? C.accent : PHASE_COLORS[3],
                      opacity: dim,
                    }}
                  />
                )}
                <div style={{ position: "absolute", left: 1718, top: y + 24, width: 2, height: 22, background: C.muted, opacity: p * dim * 0.5 }} />
              </>
            )}
            {/* vertical guide: query cell d ↔ this row's cell d */}
            {active && k < DIM && (
              <div
                style={{
                  position: "absolute",
                  left: vx(k) + VW / 2 - 1,
                  top: QV_Y + 32,
                  width: 2,
                  height: y + 19 - (QV_Y + 32),
                  background: C.accent,
                  opacity: 0.7,
                }}
              />
            )}
          </React.Fragment>
        );
      })}
      {f >= S(5.2) && (
        <div style={{ position: "absolute", left: 1462, top: ROW_Y0 - 28, ...mono(17, C.muted), opacity: seg(f, S(5.2), S(5.8)) }}>
          코사인 유사도 (−1 … +1)
        </div>
      )}

      {f >= S(19.6) && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: 828,
            padding: "14px 24px",
            borderRadius: 10,
            background: C.card,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.55,
            color: C.ink2,
            opacity: seg(f, S(19.6), S(20.4)),
          }}
        >
          <span style={mono(22, C.ink)}>{"<=>"}</span> 는 코사인 거리 = 1 − 코사인 유사도 → <b style={{ color: C.ink }}>작을수록 가깝다.</b>{" "}
          거리 {fmt(scoreOf(DATA.ranking[0]).distance, 3)} ({DATA.ranking[0]}), {fmt(scoreOf(DATA.ranking[1]).distance, 3)} ({DATA.ranking[1]}) 인 두 행이 LIMIT {DATA.topK} 로 뽑힌다.
        </div>
      )}
      <OpLog text={log} />
      <Disclaimer text={DISCLAIMER} />
    </SceneFade>
  );
};

// ============================================================ 5. Prompt
export const PromptScene: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const P = DATA.prompt;
  const lineAt = (i: number) => S(0.8) + i * S(1.8);
  const shown = P.lines.filter((_, i) => f >= lineAt(i)).length;
  const prevCum = (i: number) => (i === 0 ? 0 : P.cumTokens[i - 1]);
  // running token total: counts up to each line's exact cumulative value over 20 frames
  let total = 0;
  P.lines.forEach((_, i) => {
    if (f >= lineAt(i)) total = Math.round(prevCum(i) + (P.cumTokens[i] - prevCum(i)) * lin(f, lineAt(i), lineAt(i) + 20));
  });
  const kinds = ["system", "evidence", "evidence", "question"] as const;
  const log =
    shown === 0
      ? "prompt = system + 근거(검색 결과) + 질문"
      : `prompt += ${kinds[shown - 1] === "evidence" ? `근거 ${shown - 1}` : kinds[shown - 1] === "system" ? "지시문" : "질문"}  → 누적 ${P.cumTokens[shown - 1]} 토큰 (tiktoken)`;

  return (
    <SceneFade frames={frames}>
      <Header phase={4} title="찾은 청크가 프롬프트에 들어간다" />
      <Counter value={String(total)} label="프롬프트 토큰" />

      <div
        style={{
          position: "absolute",
          left: 80,
          top: 230,
          width: 1180,
          height: 520,
          boxSizing: "border-box",
          borderRadius: 12,
          border: `2px solid ${C.line}`,
          background: "#ffffff",
          opacity: seg(f, 0, 14),
        }}
      >
        <div style={{ position: "absolute", left: 24, top: 14, ...mono(18, C.muted) }}>prompt</div>
      </div>

      {P.lines.map((line, i) => {
        const at = lineAt(i);
        if (f < at) return null;
        const p = seg(f, at, at + 16);
        const y = 290 + i * 104;
        const isEvidence = kinds[i] === "evidence";
        const cid = isEvidence ? DATA.ranking[i - 1] : null;
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: "absolute",
                left: 108,
                top: y,
                width: 1124,
                height: 84,
                boxSizing: "border-box",
                borderRadius: 8,
                background: isEvidence ? C.accentSoft : C.card,
                border: isEvidence ? `2px solid ${C.accent}` : "none",
                opacity: p,
                transform: `translateX(${(1 - p) * (isEvidence ? 120 : 0)}px)`,
                padding: "10px 20px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
              }}
            >
              <div style={{ fontFamily: SANS, fontSize: 25, color: C.ink, whiteSpace: "nowrap" }}>{line}</div>
              {cid && (
                <div style={mono(17, C.muted)}>
                  ← {cid} · 거리 {fmt(scoreOf(cid).distance, 3)} (PGVector 검색 결과)
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}

      {/* LLM */}
      <div
        style={{
          position: "absolute",
          left: 1400,
          top: 360,
          width: 360,
          height: 160,
          boxSizing: "border-box",
          borderRadius: 12,
          border: `2px solid ${f >= S(8) ? C.accent : C.line}`,
          background: f >= S(8) ? C.accentSoft : "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 54,
          color: C.ink,
          opacity: seg(f, S(7), S(7.6)),
        }}
      >
        LLM
      </div>
      <div
        style={{
          position: "absolute",
          left: 1270,
          top: 438,
          width: 120 * seg(f, S(7.6), S(8.4)),
          height: 4,
          background: C.accent,
          borderRadius: 2,
        }}
      />
      {f >= S(8.8) && (
        <div
          style={{
            position: "absolute",
            left: 1400,
            top: 560,
            width: 360,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.5,
            color: C.ink2,
            opacity: seg(f, S(8.8), S(9.5)),
          }}
        >
          근거 {DATA.topK}개를 읽고 답변을 만든다 → 출처 {DATA.ranking.slice(0, DATA.topK).join(", ")}
        </div>
      )}
      {f >= S(9.6) && (
        <div
          style={{
            position: "absolute",
            left: 80,
            right: 80,
            top: 790,
            padding: "14px 24px",
            borderRadius: 10,
            background: C.card,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.55,
            color: C.ink2,
            opacity: seg(f, S(9.6), S(10.3)),
          }}
        >
          <b style={{ color: C.ink }}>검색(Retrieval)이 찾아온 근거를 프롬프트에 붙여</b> 모델에 넣는다. 모델은 저장소 전체가 아니라
          이 {DATA.topK}개 청크만 보고 답한다.
        </div>
      )}
      <OpLog text={log} />
      <Disclaimer text={DISCLAIMER} />
    </SceneFade>
  );
};

// ============================================================ Outro
export const Outro: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const partial = C1.tokens.filter((t) => t.partial).length;
  const top = DATA.ranking.slice(0, DATA.topK);
  const recap = [
    `c1 → ${C1.tokenCount}개 토큰 (바이트 조각 ${partial}개)`,
    `토큰 벡터 ${C1.tokenCount}개 → 평균 → 청크 벡터 1개 (${DIM}차원)`,
    `행 ${DATA.chunks.length}개 저장 (id · 본문 · 벡터)`,
    `거리 ${top.map((id) => `${id} ${fmt(scoreOf(id).distance, 3)}`).join(", ")} 가 가장 가깝다`,
    `근거 ${DATA.topK}개 + 질문 = 프롬프트 ${DATA.prompt.tokenCount}토큰`,
  ];
  return (
    <SceneFade frames={frames}>
      <div style={{ position: "absolute", left: 80, top: 60, fontFamily: SERIF, fontWeight: 700, fontSize: 56, color: C.ink, opacity: seg(f, 0, 14) }}>
        한 줄 요약
      </div>
      {recap.map((text, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 80,
            top: 170 + i * 76,
            height: 60,
            display: "flex",
            alignItems: "center",
            gap: 22,
            opacity: seg(f, 8 + i * 8, 24 + i * 8),
            transform: `translateX(${(1 - seg(f, 8 + i * 8, 24 + i * 8)) * 30}px)`,
          }}
        >
          <span
            style={{
              width: 250,
              height: 52,
              borderRadius: 26,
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
            {i + 1} {PHASE_NAMES[i]}
          </span>
          <span style={{ fontFamily: SANS, fontSize: 30, color: C.ink }}>{text}</span>
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 80,
          right: 80,
          top: 610,
          padding: "24px 32px",
          borderRadius: 12,
          background: C.card,
          fontFamily: SANS,
          fontSize: 27,
          lineHeight: 1.65,
          color: C.ink2,
          opacity: seg(f, 60, 84),
        }}
      >
        <div style={{ ...mono(20, C.accent), fontWeight: 700, marginBottom: 6 }}>이 프로젝트의 현재 구현과 다른 점</div>
        · 토큰이 아니라 <b style={{ color: C.ink }}>청크(문서·조문·표 행) 단위</b>로 임베딩한다. tiktoken은 토큰 수 한도(8191) 검사에 쓴다.
        <br />· 색인은 <b style={{ color: C.ink }}>로컬 JSON</b>에 저장하고 코사인 유사도는 파이썬이 계산한다. PGVector는 아직 쓰지 않는다.
        <br />· 이 영상의 문장과 벡터 값은 가상 예시이고, 토큰 id만 실제 tiktoken 값이다.
      </div>
      <Disclaimer text="개념 설명용 영상 · 현재 코드 기준: src/ingestion/chunking.py, src/infrastructure/stores.py, src/retrieval/search.py" />
    </SceneFade>
  );
};
