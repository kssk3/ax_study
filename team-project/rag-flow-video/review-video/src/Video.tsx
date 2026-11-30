import React from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { SVGS } from "./data";
import { INTRO, OUTRO, SECTIONS } from "./content";
import { BLOCKS, TOTAL_FRAMES } from "./timeline";

const C = {
  bg: "#F4F2EC",
  card: "#FFFFFF",
  ink: "#2C2C2A",
  muted: "#73726C",
  line: "#D3D1C7",
  coral: "#D85A30",
  coralBg: "#FAECE7",
  teal: "#1D9E75",
  purple: "#534AB7",
};
const FONT = `-apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
const ease = Easing.bezier(0.6, 0, 0.2, 1);

/** Fade + slight rise in at the start, fade out at the end of a block. */
const useBlockFade = (frames: number) => {
  const f = useCurrentFrame();
  const fin = interpolate(f, [0, 12], [0, 1], { extrapolateRight: "clamp", easing: ease });
  const fout = interpolate(f, [frames - 10, frames], [1, 0], { extrapolateLeft: "clamp" });
  return { opacity: Math.min(fin, fout), translateY: (1 - fin) * 24 };
};

const Pad = (n: number) => String(n).padStart(2, "0");

// ------------------------------------------------------------------ SVG synced to frames

/**
 * Plays a CSS-keyframe SVG deterministically: every animation is paused and offset with a
 * negative delay equal to the current video time, so each rendered frame is exact.
 */
const SyncedSvg: React.FC<{ index: number; width: number; scopeId: string }> = ({ index, width, scopeId }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { svg, height, duration } = SVGS[index];
  const t = (frame / fps) % duration;
  const scale = width / 680;
  const sized = svg.replace(/width="680" height="\d+"/, `width="${width}" height="${Math.round(height * scale)}"`);
  return (
    <>
      <style>{`#${scopeId} *{animation-play-state:paused!important;animation-delay:-${t.toFixed(3)}s!important}`}</style>
      <div id={scopeId} dangerouslySetInnerHTML={{ __html: sized }} />
    </>
  );
};

// ------------------------------------------------------------------ blocks

const Intro: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity, translateY } = useBlockFade(frames);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 200px", opacity }}>
      <div style={{ transform: `translateY(${translateY}px)` }}>
        <div style={{ fontSize: 34, color: C.coral, fontWeight: 600, marginBottom: 18 }}>code motion graphics</div>
        <div style={{ fontSize: 92, fontWeight: 700, color: C.ink, letterSpacing: -2 }}>{INTRO.title}</div>
        <div style={{ fontSize: 40, color: C.muted, marginTop: 16 }}>{INTRO.subtitle}</div>
        <div style={{ marginTop: 70, display: "flex", gap: 28 }}>
          {SECTIONS.map((s, i) => {
            const p = spring({ frame: f - 18 - i * 8, fps, config: { damping: 200 } });
            return (
              <div
                key={s.title}
                style={{
                  opacity: p,
                  transform: `translateY(${(1 - p) * 30}px)`,
                  background: C.card,
                  border: `2px solid ${C.line}`,
                  borderRadius: 20,
                  padding: "26px 34px",
                  minWidth: 380,
                }}
              >
                <div style={{ fontSize: 28, color: C.coral, fontWeight: 700 }}>{Pad(i + 1)}</div>
                <div style={{ fontSize: 38, color: C.ink, fontWeight: 650, marginTop: 6 }}>{s.title}</div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Chapter: React.FC<{ frames: number; section: number }> = ({ frames, section }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity } = useBlockFade(frames);
  const s = SECTIONS[section];
  const num = spring({ frame: f, fps, config: { damping: 18, mass: 0.8 } });
  const txt = spring({ frame: f - 8, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 220px", opacity }}>
      <div style={{ display: "flex", alignItems: "center", gap: 70 }}>
        <div
          style={{
            fontSize: 260,
            fontWeight: 800,
            color: C.coral,
            transform: `scale(${0.6 + 0.4 * num})`,
            lineHeight: 1,
          }}
        >
          {Pad(section + 1)}
        </div>
        <div style={{ opacity: txt, transform: `translateX(${(1 - txt) * 40}px)` }}>
          <div style={{ fontSize: 30, color: C.muted }}>
            Section {section + 1} / {SECTIONS.length}
          </div>
          <div style={{ fontSize: 96, fontWeight: 700, color: C.ink, letterSpacing: -2 }}>{s.title}</div>
          <div style={{ fontSize: 42, color: C.ink, marginTop: 14, maxWidth: 1100 }}>{s.takeaway}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ frames: number; section: number }> = ({ frames, section }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity, translateY } = useBlockFade(frames);
  const s = SECTIONS[section];
  const svg = SVGS[s.svgIndex];
  // fit the graphic inside 1600 x 680
  const width = Math.min(1600, Math.floor((680 / svg.height) * 680));
  return (
    <AbsoluteFill style={{ padding: "56px 120px 0", opacity }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 24 }}>
        <div
          style={{
            fontSize: 28,
            fontWeight: 700,
            color: C.coral,
            background: C.coralBg,
            borderRadius: 999,
            padding: "6px 20px",
          }}
        >
          {Pad(section + 1)} / {Pad(SECTIONS.length)}
        </div>
        <div style={{ fontSize: 54, fontWeight: 700, color: C.ink }}>{s.title}</div>
        <div style={{ fontSize: 32, color: C.muted }}>— {s.takeaway}</div>
      </div>
      <div
        style={{
          marginTop: 36,
          display: "flex",
          justifyContent: "center",
          transform: `translateY(${translateY}px)`,
        }}
      >
        <SyncedSvg index={s.svgIndex} width={width} scopeId={`scene${section}`} />
      </div>
      <div style={{ position: "absolute", left: 120, right: 120, bottom: 96, display: "flex", gap: 28 }}>
        {s.points.map((p, i) => {
          const at = Math.round(s.pointAt[i] * fps);
          const v = spring({ frame: f - at, fps, config: { damping: 200 } });
          return (
            <div
              key={p}
              style={{
                flex: 1,
                opacity: v,
                transform: `translateY(${(1 - v) * 20}px)`,
                background: C.card,
                borderLeft: `8px solid ${i === 0 ? C.purple : C.teal}`,
                padding: "20px 28px",
                fontSize: 32,
                color: C.ink,
              }}
            >
              {p}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const Outro: React.FC<{ frames: number }> = ({ frames }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { opacity } = useBlockFade(frames);
  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 220px", opacity }}>
      <div style={{ fontSize: 96, fontWeight: 700, color: C.ink, marginBottom: 50 }}>{OUTRO.title}</div>
      {OUTRO.lines.map((l, i) => {
        const v = spring({ frame: f - 10 - i * 14, fps, config: { damping: 200 } });
        return (
          <div
            key={l}
            style={{
              opacity: v,
              transform: `translateX(${(1 - v) * 40}px)`,
              display: "flex",
              alignItems: "center",
              gap: 28,
              fontSize: 46,
              color: C.ink,
              marginBottom: 30,
            }}
          >
            <span
              style={{
                width: 58,
                height: 58,
                borderRadius: 999,
                background: C.coral,
                color: "#fff",
                fontSize: 30,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {i + 1}
            </span>
            {l}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ progress bar

const Progress: React.FC = () => {
  const f = useCurrentFrame();
  const chapters = BLOCKS.filter((b) => b.kind === "chapter");
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end" }}>
      <div style={{ position: "relative", height: 10, background: C.line, margin: "0 120px 44px", borderRadius: 999 }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: `${(f / TOTAL_FRAMES) * 100}%`,
            background: C.coral,
            borderRadius: 999,
          }}
        />
        {chapters.map((b) => (
          <div
            key={b.from}
            style={{
              position: "absolute",
              left: `${(b.from / TOTAL_FRAMES) * 100}%`,
              top: -6,
              width: 4,
              height: 22,
              background: C.ink,
              borderRadius: 2,
            }}
          />
        ))}
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ root

export const ReviewVideo: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg, fontFamily: FONT }}>
    {BLOCKS.map((b) => (
      <Sequence key={`${b.kind}-${b.from}`} from={b.from} durationInFrames={b.frames} name={b.kind}>
        {b.kind === "intro" && <Intro frames={b.frames} />}
        {b.kind === "chapter" && <Chapter frames={b.frames} section={b.section} />}
        {b.kind === "scene" && <Scene frames={b.frames} section={b.section} />}
        {b.kind === "outro" && <Outro frames={b.frames} />}
      </Sequence>
    ))}
    <Progress />
  </AbsoluteFill>
);
