import { SVGS } from "./data";
import { FPS, SECTIONS } from "./content";

const sec = (s: number) => Math.round(s * FPS);

export const INTRO_FRAMES = sec(4);
export const CHAPTER_FRAMES = sec(3);
export const SCENE_TAIL_FRAMES = sec(1);
export const OUTRO_FRAMES = sec(6);

export type Block =
  | { kind: "intro"; from: number; frames: number }
  | { kind: "chapter"; from: number; frames: number; section: number }
  | { kind: "scene"; from: number; frames: number; section: number }
  | { kind: "outro"; from: number; frames: number };

export const sceneFrames = (i: number) =>
  sec(SVGS[SECTIONS[i].svgIndex].duration * SECTIONS[i].loops) + SCENE_TAIL_FRAMES;

export const BLOCKS: Block[] = (() => {
  const blocks: Block[] = [];
  let t = 0;
  type NoFrom<T> = T extends unknown ? Omit<T, "from"> : never; // distribute over the union
  const push = (b: NoFrom<Block>) => {
    blocks.push({ ...b, from: t } as Block);
    t += b.frames;
  };
  push({ kind: "intro", frames: INTRO_FRAMES });
  SECTIONS.forEach((_, i) => {
    push({ kind: "chapter", frames: CHAPTER_FRAMES, section: i });
    push({ kind: "scene", frames: sceneFrames(i), section: i });
  });
  push({ kind: "outro", frames: OUTRO_FRAMES });
  return blocks;
})();

export const TOTAL_FRAMES = BLOCKS.reduce((n, b) => n + b.frames, 0);
