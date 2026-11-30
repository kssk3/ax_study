import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FONT, FONT_CSS, MONO, T } from "../template/theme";

// Shared building blocks for the project-flow video (template confirmed 2026-11-24).
export { FONT, MONO, T };
export const OK = "#6FD3A6";
export const BAD = "#F2837A";
export const WARN = "#F2C46D";
export const DRAFT_MARK = "시안 v0 · 담당자 확인 전";

export type Title = { pre: string; accent: string; post?: string };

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
          document.fonts.load(`800 40px "Pretendard"`, "가나다"),
          document.fonts.load(`600 40px "Pretendard"`, "가나다"),
          document.fonts.load(`400 40px "Pretendard"`, "가나다"),
          document.fonts.load(`500 20px "JetBrains Mono"`, "DATA 02"),
          document.fonts.load(`700 20px "JetBrains Mono"`, "02"),
        ]),
      )
      .finally(() => continueRender(handle));
  }, [handle]);
};

/** Spring progress that starts at `delay` frames into the current Sequence. */
export const useIn = (delay: number) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - delay, fps, config: { damping: 200 } });
};

export const useFade = (frames: number) => {
  const f = useCurrentFrame();
  return Math.min(
    interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp" }),
    interpolate(f, [frames - 10, frames], [1, 0], { extrapolateLeft: "clamp" }),
  );
};

/** Step clock for a scene: which step is on screen, and a spring for "step k has started". */
export const useSteps = (count: number, stepSec: number) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const step = Math.min(count - 1, Math.floor(f / (stepSec * fps)));
  const on = (k: number) =>
    spring({ frame: f - Math.round(k * stepSec * fps), fps, config: { damping: 200 } });
  const bounce = (k: number) =>
    spring({ frame: f - Math.round(k * stepSec * fps), fps, config: { damping: 14, mass: 0.8 } });
  return { step, on, bounce };
};

export const TitleText: React.FC<{ t: Title }> = ({ t }) => (
  <>
    {t.pre}
    <span style={{ color: T.accent }}>{t.accent}</span>
    {t.post ?? ""}
  </>
);

export const Pill: React.FC<{
  children: React.ReactNode;
  color?: string;
  size?: number;
  border?: string;
  bg?: string;
}> = ({ children, color = T.text, size = 32, border = T.line, bg = T.surface }) => (
  <div
    style={{
      border: `2px solid ${border}`,
      background: bg,
      borderRadius: 999,
      padding: `${size * 0.3}px ${size * 0.9}px`,
      fontSize: size,
      fontWeight: 600,
      color,
      whiteSpace: "nowrap",
    }}
  >
    {children}
  </div>
);

export type ChapterMeta = { no: string; eyebrow: string; owners: string[] };

/** Fixed on every screen: chapter eyebrow (left) and who should watch it (right). */
export const OwnerBar: React.FC<{ ch: ChapterMeta; showEyebrow: boolean }> = ({ ch, showEyebrow }) => {
  const v = useIn(3);
  return (
    <div style={{ position: "absolute", left: 72, right: 72, top: 44, display: "flex", alignItems: "center", opacity: v }}>
      {showEyebrow && (
        <div style={{ fontFamily: MONO, fontSize: 26, letterSpacing: "0.14em", color: T.muted }}>
          <span style={{ color: T.accent, fontWeight: 700, marginRight: 22 }}>{ch.no}</span>
          {ch.eyebrow}
        </div>
      )}
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ fontSize: 22, fontWeight: 600, color: T.muted, marginRight: 6 }}>참고 담당</span>
        {ch.owners.map((o) => (
          <Pill key={o} color={T.accent} size={26}>
            {o}
          </Pill>
        ))}
      </div>
    </div>
  );
};

const Footer: React.FC<{ source?: string }> = ({ source }) => (
  <div
    style={{
      position: "absolute",
      left: 72,
      right: 72,
      bottom: 30,
      display: "flex",
      fontFamily: MONO,
      fontSize: 19,
      color: T.muted,
    }}
  >
    <span>{source ? `근거: ${source}` : ""}</span>
    <span style={{ marginLeft: "auto", fontFamily: "inherit" }}>{DRAFT_MARK}</span>
  </div>
);

// ------------------------------------------------------------------ chapter card

export const ChapterCard: React.FC<{ ch: ChapterMeta; title: Title; chips: string[]; frames: number }> = ({
  ch,
  title,
  chips,
  frames,
}) => {
  const opacity = useFade(frames);
  const a = useIn(6);
  const b = useIn(14);
  return (
    <AbsoluteFill style={{ opacity }}>
      <OwnerBar ch={ch} showEyebrow={false} />
      <AbsoluteFill style={{ justifyContent: "center", padding: "0 72px" }}>
        <div style={{ opacity: a, transform: `translateY(${(1 - a) * 20}px)` }}>
          <div style={{ fontFamily: MONO, fontSize: 30, letterSpacing: "0.14em", color: T.muted }}>
            <span style={{ color: T.accent, fontWeight: 700, fontSize: 44, marginRight: 30 }}>{ch.no}</span>
            {ch.eyebrow}
          </div>
        </div>
        <div
          style={{
            opacity: b,
            transform: `translateY(${(1 - b) * 28}px)`,
            fontSize: 110,
            fontWeight: 800,
            letterSpacing: -3,
            color: T.text,
            marginTop: 26,
            lineHeight: 1.15,
            wordBreak: "keep-all",
          }}
        >
          <TitleText t={title} />
        </div>
        <div style={{ display: "flex", gap: 22, marginTop: 60 }}>
          {chips.map((c, i) => (
            <ChipIn key={c} delay={26 + i * 6}>
              {c}
            </ChipIn>
          ))}
        </div>
      </AbsoluteFill>
      <Footer />
    </AbsoluteFill>
  );
};

const ChipIn: React.FC<{ delay: number; children: React.ReactNode }> = ({ delay, children }) => {
  const v = useIn(delay);
  return (
    <div style={{ opacity: v, transform: `scale(${0.9 + 0.1 * v})` }}>
      <Pill>{children}</Pill>
    </div>
  );
};

// ------------------------------------------------------------------ scene shell

export const STAGE = { x: 72, y: 300, w: 1776, h: 500 };

/** Title, badges, the stage box (children drawn inside it), step caption and source line. */
export const SceneShell: React.FC<{
  ch: ChapterMeta;
  title: Title;
  badges?: string[];
  captions: string[];
  step: number;
  source?: string;
  frames: number;
  framed?: boolean;
  capIn: number; // caption fade for the current step, computed from the step clock
  tall?: boolean; // bigger stage (badges move to the title row) for reused artifact scenes
  children: React.ReactNode;
}> = ({ ch, title, badges = [], captions, step, source, frames, framed = true, capIn, tall = false, children }) => {
  const opacity = useFade(frames);
  const box = tall ? { ...STAGE, y: 206, h: 614 } : STAGE;
  return (
    <AbsoluteFill style={{ opacity }}>
      <OwnerBar ch={ch} showEyebrow />
      <div style={{ position: "absolute", left: 72, top: 124, fontSize: 56, fontWeight: 800, color: T.text, letterSpacing: -1 }}>
        <TitleText t={title} />
      </div>
      <div style={tall ? { position: "absolute", right: 72, top: 134, display: "flex", gap: 12 } : { position: "absolute", left: 72, top: 212, display: "flex", gap: 12 }}>
        {badges.map((b) => (
          <Pill key={b} size={22} color={T.muted}>
            {b}
          </Pill>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: box.x,
          top: box.y,
          width: box.w,
          height: box.h,
          border: framed ? `2px solid ${T.line}` : "none",
          borderRadius: 28,
          overflow: "hidden",
        }}
      >
        {children}
      </div>
      <CaptionBar step={step} total={captions.length} text={captions[step]} v={capIn} />
      <Footer source={source} />
    </AbsoluteFill>
  );
};

const CaptionBar: React.FC<{ step: number; total: number; text: string; v: number }> = ({ step, total, text, v }) => {
  return (
    <div
      style={{
        position: "absolute",
        left: 72,
        right: 72,
        top: 830,
        borderLeft: `6px solid ${T.accent}`,
        background: T.surface,
        borderRadius: "0 16px 16px 0",
        padding: "18px 30px",
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.1em", color: T.muted }}>
        STEP {step + 1} / {total}
      </div>
      <div style={{ fontSize: 33, color: T.text, marginTop: 6, wordBreak: "keep-all", opacity: v }}>{text}</div>
    </div>
  );
};

// ------------------------------------------------------------------ role card

export const RoleCard: React.FC<{ ch: ChapterMeta; name: string; rows: Array<[string, string]>; source: string; frames: number }> = ({
  ch,
  name,
  rows,
  source,
  frames,
}) => {
  const opacity = useFade(frames);
  const head = useIn(4);
  return (
    <AbsoluteFill style={{ opacity }}>
      <OwnerBar ch={ch} showEyebrow />
      <div style={{ position: "absolute", left: 72, top: 140, opacity: head, fontSize: 76, fontWeight: 800, color: T.text, letterSpacing: -2 }}>
        역할 카드, <span style={{ color: T.accent }}>{name}</span>
      </div>
      <div style={{ position: "absolute", left: 72, right: 72, top: 290, display: "grid", gap: 18 }}>
        {rows.map(([k, v], i) => (
          <RoleRow key={k} delay={12 + i * 8} label={k} text={v} />
        ))}
      </div>
      <Footer source={source} />
    </AbsoluteFill>
  );
};

const RoleRow: React.FC<{ delay: number; label: string; text: string }> = ({ delay, label, text }) => {
  const v = useIn(delay);
  return (
    <div
      style={{
        opacity: v,
        transform: `translateX(${(1 - v) * 30}px)`,
        display: "grid",
        gridTemplateColumns: "220px 1fr",
        alignItems: "center",
        background: T.surface,
        border: `2px solid ${T.line}`,
        borderRadius: 20,
        padding: "24px 34px",
      }}
    >
      <div style={{ fontSize: 28, fontWeight: 700, color: T.accent }}>{label}</div>
      <div style={{ fontSize: 32, color: T.text, wordBreak: "keep-all", lineHeight: 1.4 }}>{text}</div>
    </div>
  );
};

// ------------------------------------------------------------------ small drawing helpers

/** A rounded card used inside stages. `state`: idle (dim) · active (accent) · done (normal). */
export const Node: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  state: "idle" | "active" | "done";
  children: React.ReactNode;
}> = ({ x, y, w, h, state, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      boxSizing: "border-box",
      background: state === "active" ? T.accentSoft : T.surface,
      border: `2px solid ${state === "active" ? T.accent : T.line}`,
      borderRadius: 18,
      padding: "14px 18px",
      opacity: state === "idle" ? 0.38 : 1,
      transition: "none",
    }}
  >
    {children}
  </div>
);
