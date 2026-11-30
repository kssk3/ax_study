import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C, SANS } from "./theme";
import { ProgressBar, S, useFonts } from "./parts";
import { Embed, Intro, Tokenize } from "./scenesA";
import { Outro, PromptScene, Search, Store } from "./scenesB";

// Timeline (seconds). Phases 1-5 drive the progress bar; intro/outro sit outside it.
const PLAN: { key: string; seconds: number; Comp: React.FC<{ frames: number }>; phase?: number }[] = [
  { key: "intro", seconds: 5, Comp: Intro },
  { key: "tokenize", seconds: 14, Comp: Tokenize, phase: 0 },
  { key: "embed", seconds: 16, Comp: Embed, phase: 1 },
  { key: "store", seconds: 12, Comp: Store, phase: 2 },
  { key: "search", seconds: 23, Comp: Search, phase: 3 },
  { key: "prompt", seconds: 12, Comp: PromptScene, phase: 4 },
  { key: "outro", seconds: 7, Comp: Outro },
];

let cursor = 0;
const SCENES = PLAN.map((p) => {
  const from = cursor;
  const frames = S(p.seconds);
  cursor += frames;
  return { ...p, from, frames };
});

export const TOTAL_FRAMES = cursor;
const PHASE_BOUNDS = SCENES.filter((s) => s.phase !== undefined).map(
  (s) => [s.from, s.from + s.frames] as [number, number],
);

export const EmbeddingFlowVideo: React.FC = () => {
  useFonts();
  return (
    // ligatures off: JetBrains Mono would fuse the pgvector operator "<=>" into a single "⟺" glyph
    <AbsoluteFill
      style={{
        background: C.bg,
        fontFamily: SANS,
        color: C.ink,
        fontVariantLigatures: "none",
        fontFeatureSettings: '"liga" 0, "calt" 0',
        wordBreak: "keep-all",
      }}
    >
      {SCENES.map(({ key, from, frames, Comp }) => (
        <Sequence key={key} from={from} durationInFrames={frames}>
          <Comp frames={frames} />
        </Sequence>
      ))}
      <ProgressBar bounds={PHASE_BOUNDS} />
    </AbsoluteFill>
  );
};
