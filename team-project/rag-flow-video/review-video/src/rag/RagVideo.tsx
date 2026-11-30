import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ARTIFACT_CSS } from "./artifact";
import { ArtifactStage } from "./ArtifactStage";
import { INTRO, OUTRO, PLAN } from "./content";
import { BLOCKS, META, TOTAL_FRAMES, type RunBlock } from "./timeline";

// Artifact palette (light) — the video reuses the page's own tokens.
const C = {
  bg: "#f2f5f4",
  surface: "#ffffff",
  ink: "#16201c",
  muted: "#5a6964",
  line: "#d3dcd8",
  accent: "#17695a",
  accentSoft: "#dcefe9",
  warn: "#a96d12",
};
const FONT = `"IBM Plex Sans KR", "Apple SD Gothic Neo", sans-serif`;
const MONO = `"IBM Plex Mono", Menlo, monospace`;
const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+KR:wght@400;500;600;700&display=block";
// stage-only override: the artifact disables transitions on .k only; also freeze SVG paths while settling
const EXTRA_CSS = `.no-anim *{transition:none!important}`;
const ease = Easing.bezier(0.33, 0, 0.2, 1);
const pad = (n: number) => String(n).padStart(2, "0");

/** Load the artifact's Google Fonts (Korean subsets included) before any frame is captured. */
const useFonts = () => {
  const [handle] = useState(() => delayRender("Loading IBM Plex fonts"));
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>("link[data-rag-fonts]");
    const ready = () =>
      Promise.all(
        ["400", "500", "600", "700"].map((w) => document.fonts.load(`${w} 20px "IBM Plex Sans KR"`, "가나다RAG")),
      )
        .then(() => document.fonts.load(`400 20px "IBM Plex Mono"`, "sdm-01-1"))
        .then(() => document.fonts.ready)
        .finally(() => continueRender(handle));
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = FONTS_URL;
      link.dataset.ragFonts = "1";
      link.onload = ready;
      link.onerror = () => continueRender(handle); // fall back to system Korean font
      document.head.appendChild(link);
    } else ready();
  }, [handle]);
};

const useFade = (frames: number) => {
  const f = useCurrentFrame();
  const a = interpolate(f, [0, 12], [0, 1], { extrapolateRight: "clamp", easing: ease });
  const b = interpolate(f, [frames - 10, frames], [1, 0], { extrapolateLeft: "clamp" });
  return { opacity: Math.min(a, b), rise: (1 - a) * 24 };
};

// ------------------------------------------------------------------ intro

const Intro: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity, rise } = useFade(frames);
  return (
    <AbsoluteFill style={{ padding: "0 180px", justifyContent: "center", opacity }}>
      <div style={{ transform: `translateY(${rise}px)` }}>
        <div style={{ fontFamily: MONO, fontSize: 30, color: C.accent }}>RAG · answer & evaluation</div>
        <div style={{ fontSize: 96, fontWeight: 700, color: C.ink, letterSpacing: -2 }}>{INTRO.title}</div>
        <div style={{ fontSize: 40, color: C.muted, marginTop: 8 }}>{INTRO.subtitle}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20, marginTop: 56 }}>
          {META.map((m, i) => {
            const v = spring({ frame: f - 14 - i * 5, fps, config: { damping: 200 } });
            return (
              <div
                key={m.short}
                style={{
                  opacity: v,
                  transform: `translateY(${(1 - v) * 24}px)`,
                  background: C.surface,
                  border: `2px solid ${C.line}`,
                  borderRadius: 14,
                  padding: "18px 26px",
                }}
              >
                <div style={{ fontFamily: MONO, fontSize: 24, color: C.accent }}>장면 {i + 1}</div>
                <div style={{ fontSize: 34, fontWeight: 600, color: C.ink }}>{m.short}</div>
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 26, color: C.muted, marginTop: 36 }}>{INTRO.disclaimer}</div>
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ chapter card

const Chapter: React.FC<{ frames: number; section: number }> = ({ frames, section }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity } = useFade(frames);
  const m = META[PLAN[section].scene];
  const head = spring({ frame: f, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ padding: "0 180px", justifyContent: "center", opacity }}>
      <div style={{ opacity: head, transform: `translateX(${(1 - head) * 40}px)` }}>
        <div style={{ fontFamily: MONO, fontSize: 34, color: C.accent }}>
          장면 {pad(section + 1)} / {pad(PLAN.length)}
        </div>
        <div style={{ fontSize: 100, fontWeight: 700, color: C.ink, letterSpacing: -2, marginTop: 4 }}>{m.short}</div>
      </div>
      <div style={{ marginTop: 48, fontSize: 28, fontWeight: 600, color: C.muted, letterSpacing: 1 }}>
        이 장면에서 기억할 것
      </div>
      <div style={{ marginTop: 16, display: "grid", gap: 14 }}>
        {m.keys.map((k, i) => {
          const v = spring({ frame: f - 14 - i * 10, fps, config: { damping: 200 } });
          return (
            <div
              key={k}
              style={{
                opacity: v,
                transform: `translateY(${(1 - v) * 18}px)`,
                display: "flex",
                gap: 18,
                fontSize: 32,
                lineHeight: 1.45,
                color: C.ink,
                maxWidth: 1500,
                wordBreak: "keep-all",
              }}
            >
              <span style={{ color: C.accent, fontWeight: 700 }}>•</span>
              <span>{k}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ scene

const SCALE = 1.5; // 880x460 stage -> 1320x690

const Scene: React.FC<{ frames: number; section: number; runs: RunBlock[] }> = ({ frames, section, runs }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity } = useFade(frames);
  const plan = PLAN[section];
  const m = META[plan.scene];

  const run = [...runs].reverse().find((r) => f >= r.from) ?? runs[0];
  const t = (f - run.from) / fps;
  const step = Math.min(run.captions.length - 1, Math.floor(t / plan.stepSec));
  const dt = t - step * plan.stepSec;
  const capIn = interpolate(dt, [0, 0.35], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ opacity }}>
      <div style={{ position: "absolute", left: 300, right: 300, top: 44, display: "flex", alignItems: "center", gap: 22 }}>
        <div
          style={{
            fontFamily: MONO,
            fontSize: 26,
            color: C.accent,
            background: C.accentSoft,
            border: `1.5px solid ${C.accent}`,
            borderRadius: 999,
            padding: "4px 18px",
          }}
        >
          장면 {section + 1} / {PLAN.length}
        </div>
        <div style={{ fontSize: 48, fontWeight: 700, color: C.ink }}>{m.short}</div>
        {run.label && <div style={{ marginLeft: "auto", fontSize: 28, fontWeight: 600, color: C.warn }}>{run.label}</div>}
      </div>
      <div
        style={{
          position: "absolute",
          left: 300 - 2,
          top: 120,
          border: `2px solid ${C.line}`,
          borderRadius: 18,
          background: C.surface,
          overflow: "hidden",
        }}
      >
        <ArtifactStage scene={plan.scene} opt={run.opt} step={step} dt={dt} scale={SCALE} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 300,
          right: 300,
          top: 836,
          minHeight: 120,
          background: C.surface,
          borderLeft: `6px solid ${C.accent}`,
          borderRadius: "0 12px 12px 0",
          padding: "14px 26px",
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 22, color: C.muted }}>
          장면 {section + 1} · 단계 {step + 1}/{run.captions.length}
        </div>
        <div style={{ fontSize: 31, lineHeight: 1.45, color: C.ink, wordBreak: "keep-all", opacity: capIn, transform: `translateY(${(1 - capIn) * 8}px)` }}>
          {run.captions[step]}
        </div>
      </div>
      <StepDots count={run.captions.length} step={step} />
    </AbsoluteFill>
  );
};

const StepDots: React.FC<{ count: number; step: number }> = ({ count, step }) => (
  <div style={{ position: "absolute", right: 300, top: 818, display: "flex", gap: 6 }}>
    {Array.from({ length: count }, (_, i) => (
      <span
        key={i}
        style={{ width: 10, height: 10, borderRadius: 999, background: i <= step ? C.accent : C.line, display: "block" }}
      />
    ))}
  </div>
);

// ------------------------------------------------------------------ outro

const Outro: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity } = useFade(frames);
  return (
    <AbsoluteFill style={{ padding: "0 180px", justifyContent: "center", opacity }}>
      <div style={{ fontSize: 88, fontWeight: 700, color: C.ink, marginBottom: 36 }}>{OUTRO.title}</div>
      {OUTRO.lines.map((l, i) => {
        const v = spring({ frame: f - 10 - i * 9, fps, config: { damping: 200 } });
        return (
          <div
            key={l}
            style={{
              opacity: v,
              transform: `translateX(${(1 - v) * 36}px)`,
              display: "flex",
              alignItems: "center",
              gap: 22,
              fontSize: 36,
              color: C.ink,
              marginBottom: 20,
            }}
          >
            <span
              style={{
                fontFamily: MONO,
                fontSize: 24,
                color: C.accent,
                background: C.accentSoft,
                border: `1.5px solid ${C.accent}`,
                borderRadius: 8,
                padding: "2px 12px",
              }}
            >
              {pad(i + 1)}
            </span>
            {l}
          </div>
        );
      })}
      <div style={{ fontSize: 26, color: C.muted, marginTop: 24 }}>{OUTRO.footnote}</div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ progress + root

const Progress: React.FC = () => {
  const f = useCurrentFrame();
  const chapters = BLOCKS.filter((b) => b.kind === "chapter");
  return (
    <div style={{ position: "absolute", left: 180, right: 180, bottom: 40, height: 8, background: C.line, borderRadius: 999 }}>
      <div style={{ width: `${(f / TOTAL_FRAMES) * 100}%`, height: "100%", background: C.accent, borderRadius: 999 }} />
      {chapters.map((b) => (
        <div
          key={b.from}
          style={{ position: "absolute", left: `${(b.from / TOTAL_FRAMES) * 100}%`, top: -6, width: 4, height: 20, background: C.ink, borderRadius: 2 }}
        />
      ))}
    </div>
  );
};

export const RagVideo: React.FC = () => {
  useFonts();
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT, color: C.ink }}>
      <style>{ARTIFACT_CSS + EXTRA_CSS}</style>
      {BLOCKS.map((b) => (
        <Sequence key={`${b.kind}-${b.from}`} from={b.from} durationInFrames={b.frames} name={b.kind}>
          {b.kind === "intro" && <Intro frames={b.frames} />}
          {b.kind === "chapter" && <Chapter frames={b.frames} section={b.section} />}
          {b.kind === "scene" && <Scene frames={b.frames} section={b.section} runs={b.runs} />}
          {b.kind === "outro" && <Outro frames={b.frames} />}
        </Sequence>
      ))}
      <Progress />
    </AbsoluteFill>
  );
};
