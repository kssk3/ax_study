import React from "react";
import { useCurrentFrame } from "remotion";
import { C, MONO, PHASE_COLORS, SANS, SERIF } from "./theme";
import { C1, DATA, DIM, emittedChars, norm } from "./data";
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
  fmt,
  lin,
  seg,
} from "./parts";

const DISCLAIMER =
  "개념 설명용 · 문장과 벡터 값은 가상 예시 · 토큰 id는 tiktoken(cl100k_base)으로 계산한 실제 값";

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
          top: 190,
          textAlign: "center",
          fontFamily: SERIF,
          fontWeight: 700,
          fontSize: 92,
          lineHeight: 1.25,
          color: C.ink,
          opacity: seg(f, 0, 16),
        }}
      >
        텍스트가 벡터가 되어
        <br />
        검색되기까지
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 460,
          textAlign: "center",
          fontFamily: SANS,
          fontSize: 32,
          color: C.ink2,
          opacity: seg(f, 10, 26),
        }}
      >
        토큰 → 임베딩 → PGVector 저장 → 유사도 검색 → 프롬프트
      </div>
      {PHASE_NAMES.map((name, i) => (
        <div
          key={name}
          style={{
            position: "absolute",
            left: 80 + i * 356,
            top: 580,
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
            fontSize: 26,
            color: C.ink,
            opacity: seg(f, 24 + i * 6, 40 + i * 6),
            transform: `translateY(${(1 - seg(f, 24 + i * 6, 40 + i * 6)) * 16}px)`,
          }}
        >
          <span style={{ fontFamily: MONO, fontSize: 20, color: C.ink2 }}>{i + 1}</span>
          {name}
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 380,
          right: 380,
          top: 760,
          padding: "22px 28px",
          borderRadius: 12,
          background: C.card,
          fontFamily: SANS,
          fontSize: 24,
          lineHeight: 1.6,
          color: C.ink2,
          textAlign: "center",
          opacity: seg(f, 60, 80),
        }}
      >
        개념 설명용 영상입니다. 문장과 벡터 값은 가상 예시이고,
        <br />
        토큰 id만 <span style={{ fontFamily: MONO }}>tiktoken</span> 으로 계산한 실제 값입니다.
      </div>
    </SceneFade>
  );
};

// ============================================================ 1. Tokenize
const CHIP_W = 92;
const CHIP_GAP = 8;
const PER_ROW = 17;
const ROW_X0 = 80 + (1760 - (PER_ROW * (CHIP_W + CHIP_GAP) - CHIP_GAP)) / 2;

export const Tokenize: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const tokens = C1.tokens;
  const n = tokens.length;
  const start = S(1.2);
  const perToken = 6;
  const shown = Math.max(0, Math.min(n, Math.floor((f - start) / perToken) + 1));
  const done = shown >= n;
  const partialCount = tokens.filter((t) => t.partial).length;
  const firstEmit = tokens.findIndex((t) => t.emits !== "");
  const consumed = emittedChars(tokens, shown);
  const cur = shown > 0 ? tokens[shown - 1] : null;

  const log = done
    ? `encode(c1) → ${n}개 토큰 · ${DATA.encoding} · 바이트 조각 ${partialCount}개 (점선 칩)`
    : cur
      ? `token ${shown}: id ${cur.id}   bytes ${cur.hex}${cur.partial ? "   (바이트 조각)" : ""}${cur.emits ? `   → "${cur.emits}"` : ""}`
      : `encode("${C1.text.slice(0, 20)}…")`;

  return (
    <SceneFade frames={frames}>
      <Header phase={0} title="문장을 토큰으로 쪼갠다" />
      <Counter value={String(shown)} label="토큰 수" />
      <div style={{ position: "absolute", left: 114, top: 232, fontFamily: MONO, fontSize: 20, color: C.muted }}>
        청크 c1 (가상 예시)
      </div>
      <div style={{ position: "absolute", right: 114, top: 232, fontFamily: MONO, fontSize: 18, color: C.muted, textAlign: "right" }}>
        칩 = 토큰 (위: id, 아래: 바이트) · 점선 · = 바이트 조각 · ␣ = 공백
      </div>
      <div
        style={{
          position: "absolute",
          left: 114,
          right: 114,
          top: 266,
          fontFamily: SANS,
          fontWeight: 600,
          fontSize: 44,
          lineHeight: 1.3,
          whiteSpace: "nowrap",
          opacity: seg(f, 0, 14),
        }}
      >
        <span style={{ color: C.ink }}>{C1.text.slice(0, consumed)}</span>
        <span style={{ color: "#c9c5b9" }}>{C1.text.slice(consumed)}</span>
      </div>

      {tokens.map((t, i) => {
        const at = start + i * perToken;
        const p = seg(f, at, at + 8);
        if (f < at) return null;
        const row = Math.floor(i / PER_ROW);
        const col = i % PER_ROW;
        return (
          <TokenChip
            key={i}
            x={ROW_X0 + col * (CHIP_W + CHIP_GAP)}
            y={(row === 0 ? 400 : 548) + (1 - p) * 14}
            token={t}
            opacity={p}
            current={!done && i === shown - 1}
          />
        );
      })}

      {/* callout: the first syllable is split into byte-fragment tokens */}
      {f >= S(8.4) && (
        <>
          <div
            style={{
              position: "absolute",
              left: ROW_X0,
              top: 510,
              width: (firstEmit + 1) * (CHIP_W + CHIP_GAP) - CHIP_GAP,
              height: 6,
              borderRadius: 3,
              background: C.accent,
              opacity: seg(f, S(8.4), S(9)),
            }}
          />
          <div
            style={{
              position: "absolute",
              left: ROW_X0 + (firstEmit + 1) * (CHIP_W + CHIP_GAP) + 12,
              top: 507,
              fontFamily: SANS,
              fontSize: 22,
              color: C.accent,
              fontWeight: 600,
              opacity: seg(f, S(8.6), S(9.2)),
              whiteSpace: "nowrap",
            }}
          >
            ← 이 {firstEmit + 1}개가 합쳐져 글자 "{tokens[firstEmit].emits}" 하나
          </div>
        </>
      )}
      {f >= S(9.4) && (
        <div
          style={{
            position: "absolute",
            left: ROW_X0,
            top: 664,
            fontFamily: SANS,
            fontSize: 24,
            color: C.ink2,
            opacity: seg(f, S(9.4), S(10)),
            whiteSpace: "nowrap",
          }}
        >
          한글은 글자(3바이트) 하나가 토큰 1~3개로 쪼개진다 ·{" "}
          <b style={{ color: C.ink }}>
            바이트 조각 토큰 {partialCount} / {n}
          </b>
        </div>
      )}

      {f >= S(10.4) && (
        <>
          <div
            style={{
              position: "absolute",
              left: ROW_X0,
              top: 716,
              fontFamily: MONO,
              fontSize: 18,
              color: C.muted,
              opacity: seg(f, S(10.4), S(10.9)),
            }}
          >
            나머지 청크도 같은 방식으로 토큰화
          </div>
          {DATA.chunks.slice(1).map((c, i) => {
            const at = S(10.6) + i * S(0.55);
            const p = seg(f, at, at + 10);
            return (
              <div
                key={c.id}
                style={{
                  position: "absolute",
                  left: ROW_X0,
                  top: 744 + i * 38,
                  display: "flex",
                  alignItems: "center",
                  gap: 18,
                  height: 34,
                  opacity: p,
                }}
              >
                <span style={{ fontFamily: MONO, fontSize: 22, color: C.muted, width: 36 }}>{c.id}</span>
                <span style={{ fontFamily: SANS, fontSize: 22, color: C.ink2, width: 700, whiteSpace: "nowrap" }}>
                  {c.text}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 22, color: C.ink, width: 120 }}>
                  {Math.round(c.tokenCount * p)} 토큰
                </span>
                <span
                  style={{
                    height: 14,
                    width: c.tokenCount * 6 * p,
                    borderRadius: 7,
                    background: PHASE_COLORS[0],
                  }}
                />
              </div>
            );
          })}
        </>
      )}
      <OpLog text={log} />
      <Disclaimer text={DISCLAIMER} />
    </SceneFade>
  );
};

// ============================================================ 2. Embed
const COL_W = 46;
const COL_GAP = 4;
const MX0 = 80 + (1760 - (34 * (COL_W + COL_GAP) - COL_GAP)) / 2;
const MY0 = 316;
const ROW_H = 15;
const ROW_PITCH = 16;
const POOL_W = 100;
const POOL_GAP = 8;
const PX0 = 80 + (1760 - (DIM * (POOL_W + POOL_GAP) - POOL_GAP)) / 2;

export const Embed: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const tokens = C1.tokens;
  const tv = C1.tokenVectors!;
  const n = tokens.length;
  const colAt = (i: number) => S(1) + i * 5;
  const cols = Math.max(0, Math.min(n, Math.floor((f - S(1)) / 5) + 1));

  const poolStart = S(7.2);
  const poolStep = 7;
  const poolK = Math.floor((f - poolStart) / poolStep); // dimension being averaged (0..DIM-1)
  const pooling = f >= poolStart && poolK < DIM;
  const poolDone = f >= poolStart + DIM * poolStep;
  const normStart = S(11.2);
  const normEnd = S(13.2);
  const normFrac = lin(f, normStart, normEnd);
  const pooledNorm = norm(C1.pooled);
  const finalNorm = norm(C1.vector);

  let counterValue = String(cols);
  let counterLabel = "토큰 벡터";
  if (f >= poolStart) {
    counterValue = `${Math.min(DIM, poolK + 1)}/${DIM}`; // poolK >= 0 once pooling has started
    counterLabel = "평균 낸 차원";
  }
  if (f >= normStart) {
    counterValue = (pooledNorm + (finalNorm - pooledNorm) * normFrac).toFixed(3);
    counterLabel = "벡터 길이 ‖v‖";
  }

  let log = "";
  if (f < poolStart) {
    const i = Math.max(0, cols - 1);
    log = `token ${tokens[i].id} → [${tv[i].slice(0, 4).map((x) => fmt(x)).join(", ")}, …]  (${DIM}차원 벡터)`;
  } else if (f < normStart) {
    const k = Math.max(0, Math.min(DIM - 1, poolK));
    log = `d${k + 1} = mean(토큰 ${n}개의 d${k + 1}) = ${fmt(C1.pooled[k], 3)}`;
  } else if (f < S(13.4)) {
    log = `v ÷ ‖v‖  →  길이 ${pooledNorm.toFixed(3)} → ${finalNorm.toFixed(3)}  (방향만 남긴다)`;
  } else {
    log = `chunk c1 → 벡터 1개 (${DIM}차원)`;
  }

  return (
    <SceneFade frames={frames}>
      <Header phase={1} title="토큰마다 벡터가 되고, 평균해 한 개로" />
      <Counter value={counterValue} label={counterLabel} />
      <div style={{ position: "absolute", left: MX0, top: 226, fontFamily: MONO, fontSize: 20, color: C.muted }}>
        토큰 {n}개 (가로) × {DIM}차원 (세로) · 파랑 = 양수, 갈색 = 음수
      </div>

      {tokens.map((t, i) => (
        <TokenChip
          key={i}
          x={MX0 + i * (COL_W + COL_GAP)}
          y={258}
          w={COL_W}
          h={44}
          token={t}
          compact
          opacity={seg(f, i * 1, i * 1 + 12)}
          current={f < poolStart && i === cols - 1}
        />
      ))}

      {tv.map((vec, i) =>
        vec.map((v, k) => {
          const at = colAt(i);
          if (f < at) return null;
          return (
            <Cell
              key={`${i}-${k}`}
              x={MX0 + i * (COL_W + COL_GAP)}
              y={MY0 + k * ROW_PITCH}
              w={COL_W}
              h={ROW_H}
              v={v}
              opacity={seg(f, at + k * 0.4, at + 10 + k * 0.4)}
            />
          );
        }),
      )}

      {/* pooling: the row being averaged is outlined, the pooled cell appears below */}
      {pooling && (
        <div
          style={{
            position: "absolute",
            left: MX0 - 4,
            top: MY0 + poolK * ROW_PITCH - 2,
            width: n * (COL_W + COL_GAP) - COL_GAP + 8,
            height: ROW_H + 4,
            border: `3px solid ${C.accent}`,
            borderRadius: 4,
            boxSizing: "border-box",
          }}
        />
      )}
      {f >= poolStart - 6 && (
        <div style={{ position: "absolute", left: PX0, top: 612, fontFamily: MONO, fontSize: 20, color: C.ink2, opacity: seg(f, poolStart - 6, poolStart + 6) }}>
          평균 (mean pooling)
        </div>
      )}
      {C1.pooled.map((v, k) => {
        const at = poolStart + k * poolStep;
        if (f < at) return null;
        return (
          <Cell
            key={k}
            x={PX0 + k * (POOL_W + POOL_GAP)}
            y={640}
            w={POOL_W}
            h={56}
            v={v}
            range={0.5}
            label
            fontSize={20}
            outline={pooling && k === poolK}
            opacity={seg(f, at, at + 8)}
          />
        );
      })}

      {f >= normStart - 6 && (
        <div style={{ position: "absolute", left: PX0, top: 716, fontFamily: MONO, fontSize: 20, color: C.ink2, opacity: seg(f, normStart - 6, normStart + 6) }}>
          정규화 (길이를 1로) → 청크 c1의 벡터
        </div>
      )}
      {C1.vector.map((v, k) => {
        const at = normStart + k * 3;
        if (f < at) return null;
        return (
          <Cell
            key={k}
            x={PX0 + k * (POOL_W + POOL_GAP)}
            y={744}
            w={POOL_W}
            h={56}
            v={v}
            range={0.5}
            label
            fontSize={20}
            opacity={seg(f, at, at + 8)}
          />
        );
      })}

      {f >= S(13.6) && (
        <div
          style={{
            position: "absolute",
            left: PX0,
            right: PX0,
            top: 822,
            fontFamily: SANS,
            fontSize: 24,
            lineHeight: 1.5,
            color: C.ink2,
            opacity: seg(f, S(13.6), S(14.3)),
          }}
        >
          <b style={{ color: C.ink }}>청크 하나 = 벡터 하나.</b> 모델마다 방식은 다르지만 대표적인 요약법이 평균 풀링이다.
          <br />
          실제 모델은 문맥을 반영하고 출력이 훨씬 길다 (text-embedding-3-small 기본 1536차원). 여기서는 {DIM}차원 가상 값이다.
        </div>
      )}
      <OpLog text={log} />
      <Disclaimer text={DISCLAIMER} />
    </SceneFade>
  );
};
