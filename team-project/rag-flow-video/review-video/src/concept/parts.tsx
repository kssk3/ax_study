import React, { useEffect, useState } from "react";
import { continueRender, delayRender, useCurrentFrame } from "remotion";
import { C, FONT_CSS, FPS, MONO, PHASE_COLORS, SANS, SERIF } from "./theme";
import type { Tok } from "./data";

// ---------- time helpers (all pure functions of the frame) ----------
export const S = (seconds: number) => Math.round(seconds * FPS);
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** 0→1 eased between frames a and b. */
export const seg = (f: number, a: number, b: number) => easeOut(clamp01((f - a) / (b - a)));
/** 0→1 linear between frames a and b. */
export const lin = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
export const fmt = (x: number, places = 2) => (x < 0 ? "−" : "") + Math.abs(x).toFixed(places);

export const useFonts = () => {
  const [handle] = useState(() => delayRender("Loading fonts"));
  useEffect(() => {
    const loads = FONT_CSS.map(
      (href) =>
        new Promise<void>((resolve) => {
          if (document.querySelector(`link[href="${href}"]`)) return resolve();
          const l = document.createElement("link");
          l.rel = "stylesheet";
          l.href = href;
          l.onload = () => resolve();
          l.onerror = () => resolve();
          document.head.appendChild(l);
        }),
    );
    Promise.all(loads)
      .then(() =>
        Promise.all([
          document.fonts.load(`700 40px "Source Serif 4"`, "Abc"),
          document.fonts.load(`700 40px "Noto Serif KR"`, "가나다"),
          document.fonts.load(`400 40px "Pretendard"`, "가나다"),
          document.fonts.load(`600 40px "Pretendard"`, "가나다"),
          document.fonts.load(`500 20px "JetBrains Mono"`, "DATA 02"),
          document.fonts.load(`700 20px "JetBrains Mono"`, "02"),
        ]),
      )
      .finally(() => continueRender(handle));
  }, [handle]);
};

// ---------- scene chrome ----------
export const PHASE_NAMES = ["토큰화", "임베딩", "PGVector 저장", "유사도 검색", "프롬프트"];

/** Wraps a scene: fades the whole scene in and out so phases cross-dissolve. */
export const SceneFade: React.FC<{ frames: number; children: React.ReactNode }> = ({
  frames,
  children,
}) => {
  const f = useCurrentFrame();
  const opacity = Math.min(lin(f, 0, 8), 1 - lin(f, frames - 8, frames));
  return <div style={{ position: "absolute", inset: 0, opacity }}>{children}</div>;
};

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
      STEP {String(phase + 1).padStart(2, "0")} / 05 · {PHASE_NAMES[phase]}
    </div>
    <div
      style={{
        position: "absolute",
        left: 80,
        top: 92,
        width: 1300,
        fontFamily: SERIF,
        fontWeight: 700,
        fontSize: 50,
        lineHeight: 1.2,
        color: C.ink,
        whiteSpace: "nowrap",
      }}
    >
      {title}
    </div>
  </>
);

export const Counter: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <div style={{ position: "absolute", right: 80, top: 40, textAlign: "right" }}>
    <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 92, lineHeight: 1, color: C.ink }}>
      {value}
    </div>
    <div style={{ fontFamily: MONO, fontSize: 20, letterSpacing: 1, color: C.muted, marginTop: 8 }}>
      {label}
    </div>
  </div>
);

export const OpLog: React.FC<{ text: string }> = ({ text }) => (
  <div
    style={{
      position: "absolute",
      left: 80,
      right: 80,
      top: 916,
      height: 40,
      display: "flex",
      alignItems: "center",
      gap: 14,
      fontFamily: MONO,
      fontSize: 24,
      color: C.ink2,
      whiteSpace: "nowrap",
      overflow: "hidden",
    }}
  >
    <span style={{ color: C.accent, fontWeight: 700 }}>›</span>
    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span>
  </div>
);

/** Persistent phase progress bar (root level, not faded). `bounds` = [start, end] frames per phase. */
export const ProgressBar: React.FC<{ bounds: [number, number][] }> = ({ bounds }) => {
  const f = useCurrentFrame();
  const first = bounds[0][0];
  const last = bounds[bounds.length - 1][1];
  const total = last - first;
  const width = 1760;
  const gap = 8;
  const usable = width - gap * (bounds.length - 1);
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
                top: 972,
                fontFamily: MONO,
                fontSize: 17,
                letterSpacing: 1,
                color: current ? C.ink : C.muted,
                fontWeight: current ? 700 : 400,
                whiteSpace: "nowrap",
              }}
            >
              {i + 1} {PHASE_NAMES[i]}
            </div>
            <div style={{ position: "absolute", left, top: 998, width: w, height: 10, background: C.line, borderRadius: 5 }} />
            <div
              style={{
                position: "absolute",
                left,
                top: 998,
                width: w * fill,
                height: 10,
                background: PHASE_COLORS[i],
                borderRadius: 5,
              }}
            />
            {current && (
              <div
                style={{
                  position: "absolute",
                  left: left + w * fill - 2,
                  top: 994,
                  width: 4,
                  height: 18,
                  background: C.accent,
                  borderRadius: 2,
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </>
  );
};

export const Disclaimer: React.FC<{ text: string }> = ({ text }) => (
  <div
    style={{
      position: "absolute",
      left: 80,
      right: 80,
      top: 1032,
      fontFamily: MONO,
      fontSize: 16,
      color: C.muted,
      whiteSpace: "nowrap",
    }}
  >
    {text}
  </div>
);

// ---------- data elements ----------
/** Background for one vector value: positive = blue-grey, negative = sand, strength = |v|/ref. */
export const heat = (v: number, ref = 1) => {
  const a = Math.min(1, Math.abs(v) / ref);
  return `rgba(${v >= 0 ? C.pos : C.neg},${(0.1 + 0.85 * a).toFixed(3)})`;
};

export const Cell: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  v: number;
  range?: number; // |v| that maps to full colour strength
  opacity?: number;
  outline?: boolean;
  label?: boolean;
  fontSize?: number;
}> = ({ x, y, w, h, v, range = 1, opacity = 1, outline = false, label = false, fontSize = 16 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      background: heat(v, range),
      borderRadius: 3,
      opacity,
      boxSizing: "border-box",
      border: outline ? `3px solid ${C.accent}` : "none",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: MONO,
      fontSize,
      color: C.ink,
    }}
  >
    {label ? fmt(v) : null}
  </div>
);

/** Piece shown for a token: the character it completes, or a dot while only a byte fragment. */
export const pieceOf = (t: Tok) => (t.emits === "" ? "·" : t.emits === " " ? "␣" : t.emits.replace(" ", "␣"));

export const TokenChip: React.FC<{
  x: number;
  y: number;
  token: Tok;
  w?: number;
  h?: number;
  current?: boolean;
  opacity?: number;
  compact?: boolean;
}> = ({ x, y, token, w = 92, h = 100, current = false, opacity = 1, compact = false }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      opacity,
      boxSizing: "border-box",
      background: token.partial ? C.card : "#ffffff",
      border: `${current ? 3 : 2}px ${token.partial ? "dashed" : "solid"} ${current ? C.accent : C.line}`,
      borderRadius: 8,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: compact ? "center" : "space-between",
      padding: compact ? 0 : "6px 4px",
      fontFamily: MONO,
    }}
  >
    <div style={{ fontSize: compact ? 13 : 16, lineHeight: 1.1, color: C.muted }}>{token.id}</div>
    {!compact && (
      <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 32, lineHeight: 1.1, color: token.emits ? C.ink : C.muted }}>
        {pieceOf(token)}
      </div>
    )}
    {/* up to 6 bytes ("ED 95 9C EB 8B A4"): wrap to two lines instead of spilling into the next chip */}
    {!compact && (
      <div style={{ fontSize: 12, lineHeight: 1.15, color: C.muted, textAlign: "center", width: w - 10 }}>
        {token.hex}
      </div>
    )}
  </div>
);
