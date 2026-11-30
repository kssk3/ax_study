import { makeScenes } from "./artifact";
import { FPS, PLAN } from "./content";

// Scene metadata (titles, keys, captions) read from the artifact itself, on a detached node.
export const META = makeScenes(document.createElement("div")).SCENES as Array<{
  short: string;
  keys: string[];
  captions: (opt: string | null) => string[];
}>;

const f = (s: number) => Math.round(s * FPS);
export const INTRO_FRAMES = f(5);
export const CHAPTER_FRAMES = f(6.5);
export const LAST_STEP_HOLD = 1.2; // extra seconds on the final step of each run
export const OUTRO_FRAMES = f(8);

export type RunBlock = { from: number; frames: number; opt: string | null; label?: string; captions: string[] };
export type Block =
  | { kind: "intro"; from: number; frames: number }
  | { kind: "chapter"; from: number; frames: number; section: number }
  | { kind: "scene"; from: number; frames: number; section: number; runs: RunBlock[] }
  | { kind: "outro"; from: number; frames: number };

export const BLOCKS: Block[] = (() => {
  const out: Block[] = [];
  let t = 0;
  out.push({ kind: "intro", from: t, frames: INTRO_FRAMES });
  t += INTRO_FRAMES;
  PLAN.forEach((p, section) => {
    out.push({ kind: "chapter", from: t, frames: CHAPTER_FRAMES, section });
    t += CHAPTER_FRAMES;
    let local = 0;
    const runs: RunBlock[] = p.runs.map((r) => {
      const captions = META[p.scene].captions(r.opt);
      const frames = f(captions.length * p.stepSec + LAST_STEP_HOLD);
      const rb = { from: local, frames, opt: r.opt, label: r.label, captions };
      local += frames;
      return rb;
    });
    out.push({ kind: "scene", from: t, frames: local, section, runs });
    t += local;
  });
  out.push({ kind: "outro", from: t, frames: OUTRO_FRAMES });
  return out;
})();

export const TOTAL_FRAMES = BLOCKS.reduce((n, b) => n + b.frames, 0);
