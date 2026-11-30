import React, { useLayoutEffect, useRef } from "react";
import { ARTIFACT_CSS, makeScenes } from "./artifactDark";
import { T } from "./kit";

// Reused artifact scenes rendered frame-accurately (same bake technique as src/rag/ArtifactStage),
// re-themed to the video template by overriding the artifact's CSS custom properties.
export const DARK_ART_CSS =
  ARTIFACT_CSS +
  `.no-anim *{transition:none!important}
.dark-art{--bg:${T.bg};--surface:${T.surface};--ink:${T.text};--muted:${T.muted};--line:${T.line};
--accent:${T.accent};--accent-soft:rgba(143,165,253,.16);--ok:#6FD3A6;--ok-soft:rgba(111,211,166,.16);
--bad:#F2837A;--bad-soft:rgba(242,131,122,.16);--warn:#F2C46D;--warn-soft:rgba(242,196,109,.16);--idle:#222932;
--font-body:"Pretendard","Apple SD Gothic Neo",sans-serif;--font-mono:"JetBrains Mono",Menlo,monospace;
color:var(--ink);font-family:var(--font-body)}`;

export const ART_META = makeScenes(document.createElement("div")).SCENES as Array<{
  short: string;
  captions: (opt: string | null) => string[];
}>;

export const DarkArtifactStage: React.FC<{ scene: number; opt: string | null; step: number; dt: number; boxW: number; boxH: number }> = ({
  scene,
  opt,
  step,
  dt,
  boxW,
  boxH,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const scale = Math.min(boxW / 880, boxH / 460);

  useLayoutEffect(() => {
    const stage = ref.current!;
    stage.innerHTML = "";
    const sc = makeScenes(stage).SCENES[scene];
    stage.classList.add("no-anim");
    const refs = sc.build(opt);
    sc.show(Math.max(0, step - 1), refs, opt);
    void stage.offsetWidth;
    stage.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    if (step === 0) return;
    stage.classList.remove("no-anim");
    void stage.offsetWidth;
    sc.show(step, refs, opt);
    const anims = stage.getAnimations({ subtree: true });
    anims.forEach((a) => {
      a.pause();
      a.currentTime = dt * 1000;
    });
    const baked: Array<[HTMLElement, string, string]> = [];
    for (const a of anims) {
      const el = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null;
      if (!el) continue;
      const cs = getComputedStyle(el);
      const props = a instanceof CSSTransition ? [a.transitionProperty] : ["transform", "box-shadow", "opacity"];
      for (const p of props) baked.push([el, p, cs.getPropertyValue(p)]);
    }
    stage.classList.add("no-anim");
    anims.forEach((a) => a.cancel());
    for (const [el, p, v] of baked) el.style.setProperty(p, v, "important");
  }, [scene, opt, step, dt]);

  return (
    <div className="dark-art" style={{ position: "absolute", left: (boxW - 880 * scale) / 2, top: (boxH - 460 * scale) / 2, width: 880 * scale, height: 460 * scale }}>
      <div ref={ref} className="stage" style={{ transform: `scale(${scale})` }} />
    </div>
  );
};
