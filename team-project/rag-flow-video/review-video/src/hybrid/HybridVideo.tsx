import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { C, SANS } from "../concept/theme";
import { S, useFonts } from "../concept/parts";
import { ProgressBar } from "./chrome";
import { Intro, Pool, Search } from "./scenes1";
import { Fuse, Outro, PromptScene, Rerank } from "./scenes2";

// Timeline (seconds). Phases 1-5 drive the progress bar; intro/outro sit outside it.
const PLAN: { key: string; seconds: number; Comp: React.FC<{ frames: number }>; phase?: number }[] = [
  { key: "intro", seconds: 6, Comp: Intro },
  { key: "pool", seconds: 11, Comp: Pool, phase: 0 },
  { key: "search", seconds: 24, Comp: Search, phase: 1 },
  { key: "fuse", seconds: 22, Comp: Fuse, phase: 2 },
  { key: "rerank", seconds: 22, Comp: Rerank, phase: 3 },
  { key: "prompt", seconds: 11, Comp: PromptScene, phase: 4 },
  { key: "outro", seconds: 10, Comp: Outro },
];

let cursor = 0;
export const SCENES = PLAN.map((p) => {
  const from = cursor;
  const frames = S(p.seconds);
  cursor += frames;
  return { ...p, from, frames };
});

export const TOTAL_FRAMES = cursor;
const PHASE_BOUNDS = SCENES.filter((s) => s.phase !== undefined).map((s) => [s.from, s.from + s.frames] as [number, number]);

export const HybridRerankVideo: React.FC = () => {
  useFonts();
  return (
    // ligatures off (JetBrains Mono fuses operators like "<=>"); keep-all stops mid-word Korean breaks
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
