import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { ChapterCard, RoleCard, T, useFonts } from "./kit";
import { CH } from "./content";
import { DARK_ART_CSS } from "./DarkArtifactStage";
import { dataScene, introScene, mapScene, queryScene, searchScene, type SceneDef } from "./scenesA";
import { evalScene, evalSortScene, genCiteScene, genGateScene, integScene, Outro, roadScene, screenScene } from "./scenesB";

export const FPS = 30;
const f = (s: number) => Math.round(s * FPS);
const CARD = f(4.5), ROLE = f(7), TAIL = 1.0, OUTRO = f(10);

// Chapter order and what each chapter shows. One list drives the full video and every clip.
export const PLAN: Array<{ key: string; scenes: SceneDef[]; role: boolean }> = [
  { key: "intro", scenes: [introScene], role: false },
  { key: "map", scenes: [mapScene], role: false },
  { key: "data", scenes: [dataScene], role: true },
  { key: "query", scenes: [queryScene], role: true },
  { key: "search", scenes: [searchScene], role: true },
  { key: "gen", scenes: [genGateScene, genCiteScene], role: true },
  { key: "screen", scenes: [screenScene], role: true },
  { key: "evalc", scenes: [evalScene, evalSortScene], role: true },
  { key: "integ", scenes: [integScene], role: true },
  { key: "roadmap", scenes: [roadScene], role: false },
  { key: "outro", scenes: [], role: false },
];

type Block = { from: number; frames: number; chapter: string; render: (frames: number) => React.ReactNode };

const chapterBlocks = (key: string): Array<Omit<Block, "from">> => {
  const p = PLAN.find((x) => x.key === key)!;
  const ch = CH[key];
  if (key === "outro") return [{ frames: OUTRO, chapter: key, render: (n) => <Outro frames={n} /> }];
  const out: Array<Omit<Block, "from">> = [
    { frames: CARD, chapter: key, render: (n) => <ChapterCard ch={ch.meta} title={ch.card.title} chips={ch.card.chips} frames={n} /> },
  ];
  for (const s of p.scenes) {
    const C = s.Comp;
    out.push({ frames: f(s.captions.length * s.stepSec + TAIL), chapter: key, render: (n) => <C frames={n} /> });
  }
  if (p.role && ch.role) {
    const r = ch.role;
    out.push({ frames: ROLE, chapter: key, render: (n) => <RoleCard ch={ch.meta} name={r.name} rows={r.rows} source={r.source} frames={n} /> });
  }
  return out;
};

const layout = (keys: string[]): Block[] => {
  let t = 0;
  return keys.flatMap((k) =>
    chapterBlocks(k).map((b) => {
      const blk = { ...b, from: t };
      t += b.frames;
      return blk;
    }),
  );
};

export const ALL_KEYS = PLAN.map((p) => p.key);
export const durationOf = (keys: string[]) => layout(keys).reduce((n, b) => n + b.frames, 0);

const Progress: React.FC<{ blocks: Block[]; total: number }> = ({ blocks, total }) => {
  const fr = useCurrentFrame();
  const starts = blocks.filter((b, i) => i === 0 || blocks[i - 1].chapter !== b.chapter).map((b) => b.from);
  return (
    <div style={{ position: "absolute", left: 72, right: 72, bottom: 8, height: 6, background: T.line, borderRadius: 999 }}>
      <div style={{ width: `${(fr / total) * 100}%`, height: "100%", background: T.accent, borderRadius: 999 }} />
      {starts.map((s) => (
        <div key={s} style={{ position: "absolute", left: `${(s / total) * 100}%`, top: -5, width: 3, height: 16, background: T.muted }} />
      ))}
    </div>
  );
};

export const ProjectFlow: React.FC<{ keys: string[]; showProgress: boolean }> = ({ keys, showProgress }) => {
  useFonts();
  const blocks = layout(keys);
  const total = blocks.reduce((n, b) => n + b.frames, 0);
  return (
    <AbsoluteFill style={{ background: T.bg, fontFamily: `"Pretendard", "Apple SD Gothic Neo", sans-serif`, color: T.text }}>
      <style>{DARK_ART_CSS}</style>
      {blocks.map((b) => (
        <Sequence key={b.from} from={b.from} durationInFrames={b.frames} name={b.chapter}>
          {b.render(b.frames)}
        </Sequence>
      ))}
      {showProgress && <Progress blocks={blocks} total={total} />}
    </AbsoluteFill>
  );
};
