import React from "react";
import { useCurrentFrame } from "remotion";
import { C, MONO, PHASE_COLORS, SANS, SERIF } from "../concept/theme";
import { lin } from "../concept/parts";

// Copies of the concept Header / ProgressBar / Disclaimer with this video's phase names
// (the concept versions hard-code the embedding video's phases) and >= 20px text.
export const PHASES = ["후보 풀", "BM25 ∥ 벡터", "RRF 융합", "리랭커", "최종 근거"];
// JetBrains Mono has no "∥" glyph (falls back to a thin bar), so mono labels use "||".
export const monoName = (i: number) => PHASES[i].replace("∥", "||");

export const DISCLAIMER =
  "개념 설명용 · 문장은 가상 예시 (공식 문서 아님) · BM25·벡터·RRF 점수는 스크립트로 계산 · 리랭커 점수는 가상";

export const mono = (s: number, color: string = C.ink2): React.CSSProperties => ({
  fontFamily: MONO,
  fontSize: s,
  color,
});

export const Header: React.FC<{ phase: number; title: string }> = ({ phase, title }) => (
  <>
    <div
      style={{
        position: "absolute",
        left: 80,
        top: 52,
        display: "flex",
        alignItems: "center",
        gap: 14,
        fontFamily: MONO,
        fontSize: 22,
        letterSpacing: 2,
        color: C.muted,
      }}
    >
      <span style={{ width: 14, height: 14, borderRadius: 7, background: PHASE_COLORS[phase] }} />
      STEP {String(phase + 1).padStart(2, "0")} / {String(PHASES.length).padStart(2, "0")} · {monoName(phase)}
    </div>
    <div
      style={{
        position: "absolute",
        left: 80,
        top: 92,
        width: 1340,
        fontFamily: SERIF,
        fontWeight: 700,
        fontSize: 48,
        lineHeight: 1.2,
        color: C.ink,
        whiteSpace: "nowrap",
      }}
    >
      {title}
    </div>
  </>
);

export const ProgressBar: React.FC<{ bounds: [number, number][] }> = ({ bounds }) => {
  const f = useCurrentFrame();
  const first = bounds[0][0];
  const total = bounds[bounds.length - 1][1] - first;
  const gap = 8;
  const usable = 1760 - gap * (bounds.length - 1);
  let x = 80;
  return (
    <>
      {bounds.map(([a, b], i) => {
        const w = (usable * (b - a)) / total;
        const fill = lin(f, a, b);
        const current = f >= a && f < b;
        const left = x;
        x += w + gap;
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: "absolute",
                left,
                top: 966,
                ...mono(20, current ? C.ink : C.muted),
                fontWeight: current ? 700 : 400,
                whiteSpace: "nowrap",
              }}
            >
              {i + 1} {monoName(i)}
            </div>
            <div style={{ position: "absolute", left, top: 998, width: w, height: 10, background: C.line, borderRadius: 5 }} />
            <div
              style={{ position: "absolute", left, top: 998, width: w * fill, height: 10, background: PHASE_COLORS[i], borderRadius: 5 }}
            />
            {current && (
              <div
                style={{ position: "absolute", left: left + w * fill - 2, top: 994, width: 4, height: 18, background: C.accent, borderRadius: 2 }}
              />
            )}
          </React.Fragment>
        );
      })}
    </>
  );
};

// Opaque equivalents of the translucent fills over the cream background, so a card that passes
// over another card during a reorder fully covers it.
export const FILL = {
  card: "#ffffff",
  chosen: "#f4e5df", // C.accentSoft (accent @ 12%) composited on C.bg
  dim: "#fcfbf9", // white @ 40% on C.bg (the look of a dimmed card)
};

/** Position of a row that moves from slot `from` to slot `to` while progress p goes 0 → 1. */
export const slotY = (y0: number, pitch: number, from: number, to: number, p: number) => y0 + (from + (to - from) * p) * pitch;

/**
 * Stacking order while a list reorders: the row that travels further is drawn above, and among
 * equal distances the one moving up wins, so every crossing has one fixed, intended top card.
 */
export const rowZ = (from: number, to: number) => 10 + Math.abs(to - from) * 2 + (to < from ? 1 : 0);

/**
 * Content opacity for row i while rows cross: as soon as a higher-z card covers part of this card,
 * its text fades out, so no half-hidden sliver of text peeks out from under the card on top.
 * Rows at rest never overlap (pitch > height), so this is 1 outside the reorder window.
 */
export const coverFade = (ys: number[], zs: number[], i: number, h: number) => {
  let cover = 0;
  ys.forEach((y, j) => {
    if (j !== i && zs[j] > zs[i]) cover = Math.max(cover, Math.max(0, h - Math.abs(y - ys[i])) / h);
  });
  return 1 - Math.min(1, cover * 8);
};

/**
 * One list row as a single opaque card: everything inside is positioned relative to the card and
 * clipped to it, and the whole card moves with one translateY, so no row content can leak onto
 * another row while rows cross. `children` fade with `contentOpacity`; `overlay` does not.
 */
export const RowCard: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  bg: string;
  borderColor: string;
  borderWidth: number;
  opacity?: number;
  contentOpacity?: number;
  overlay?: React.ReactNode;
  children: React.ReactNode;
}> = ({ x, y, w, h, z, bg, borderColor, borderWidth, opacity = 1, contentOpacity = 1, overlay, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: 0,
      width: w,
      height: h,
      transform: `translateY(${y}px)`,
      zIndex: z,
      overflow: "hidden",
      borderRadius: 8,
      background: bg,
      opacity,
    }}
  >
    <div style={{ position: "absolute", inset: 0, opacity: contentOpacity }}>{children}</div>
    {overlay}
    {/* border drawn on top as its own layer so its width never shifts the content */}
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: 8,
        boxSizing: "border-box",
        border: `${borderWidth}px solid ${borderColor}`,
      }}
    />
  </div>
);

export const Footer: React.FC<{ text?: string }> = ({ text = DISCLAIMER }) => (
  <div style={{ position: "absolute", left: 80, right: 80, top: 1028, ...mono(20, C.muted), whiteSpace: "nowrap" }}>
    {text}
  </div>
);

export const Badge: React.FC<{ x: number; y: number; n: number | string; on?: boolean; opacity?: number; size?: number }> = ({
  x,
  y,
  n,
  on = true,
  opacity = 1,
  size = 36,
}) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: size,
      height: size,
      borderRadius: size / 2,
      boxSizing: "border-box",
      background: on ? C.accent : "#ffffff",
      border: on ? "none" : `2px solid ${C.muted}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      ...mono(size * 0.58, on ? "#fff" : C.ink2),
      fontWeight: 700,
      opacity,
    }}
  >
    {n}
  </div>
);

/** Sentence with per-character highlight (mark[i] true → highlighted). */
export const MarkedText: React.FC<{
  text: string;
  mark: boolean[];
  color: string;
  progress?: number; // 0..1 how much of the highlight is revealed (left to right)
  style?: React.CSSProperties;
}> = ({ text, mark, color, progress = 1, style }) => {
  const upto = Math.round(text.length * progress);
  const parts: { s: string; on: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const on = mark[i] && i < upto;
    const last = parts[parts.length - 1];
    if (last && last.on === on) last.s += text[i];
    else parts.push({ s: text[i], on });
  }
  return (
    <span style={{ fontFamily: SANS, ...style }}>
      {parts.map((p, i) =>
        p.on ? (
          <span key={i} style={{ background: color, borderRadius: 4, boxDecorationBreak: "clone" }}>
            {p.s}
          </span>
        ) : (
          <span key={i}>{p.s}</span>
        ),
      )}
    </span>
  );
};

export const DistrictTag: React.FC<{ d: string | null; style?: React.CSSProperties }> = ({ d, style }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      height: 30,
      padding: "0 10px",
      borderRadius: 15,
      background: d === null ? PHASE_COLORS[1] : d === "서대문구" ? PHASE_COLORS[2] : PHASE_COLORS[3],
      fontFamily: SANS,
      fontWeight: 600,
      fontSize: 20,
      color: C.ink,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {d === null ? "공통" : d}
  </span>
);
