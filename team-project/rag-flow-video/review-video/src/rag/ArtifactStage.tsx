import React, { useLayoutEffect, useRef } from "react";
import { makeScenes } from "./artifact";

/**
 * Renders one step of an artifact scene, frame-accurately.
 *
 * The artifact animates with CSS transitions (real time). Remotion screenshots frames, and paused
 * animations do not survive until the capture (they are advanced to their end before the shot).
 * So each frame we:
 *   1. build the scene and settle the previous step with transitions off,
 *   2. apply the current step, pin every running animation to `dt` (Web Animations API),
 *   3. bake the interpolated computed values into inline !important styles and cancel the
 *      animations, so the DOM is static and exact at capture time.
 */
export const ArtifactStage: React.FC<{
  scene: number;
  opt: string | null;
  step: number;
  dt: number; // seconds since this step started
  scale: number;
}> = ({ scene, opt, step, dt, scale }) => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stage = ref.current!;
    stage.innerHTML = "";
    const sc = makeScenes(stage).SCENES[scene];

    // 1) previous step, no transitions
    stage.classList.add("no-anim");
    const refs = sc.build(opt);
    sc.show(Math.max(0, step - 1), refs, opt);
    void stage.offsetWidth; // flush styles
    // one-shot keyframe animations (shake/flash) begun by the previous state must not replay
    stage.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    if (step === 0) return;

    // 2) current step with transitions, pinned to dt
    stage.classList.remove("no-anim");
    void stage.offsetWidth;
    sc.show(step, refs, opt);
    const anims = stage.getAnimations({ subtree: true });
    anims.forEach((a) => {
      a.pause();
      a.currentTime = dt * 1000;
    });

    // 3) bake interpolated values, then drop the animations
    const baked: Array<[HTMLElement, string, string]> = [];
    for (const a of anims) {
      const el = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null;
      if (!el) continue;
      const cs = getComputedStyle(el);
      const props =
        a instanceof CSSTransition ? [a.transitionProperty] : ["transform", "box-shadow", "opacity"]; // CSSAnimation
      for (const p of props) baked.push([el, p, cs.getPropertyValue(p)]);
    }
    stage.classList.add("no-anim"); // no new transitions while writing inline values
    anims.forEach((a) => a.cancel());
    for (const [el, p, v] of baked) el.style.setProperty(p, v, "important");
  }, [scene, opt, step, dt]);

  return (
    <div style={{ position: "relative", width: 880 * scale, height: 460 * scale }}>
      <div ref={ref} className="stage" style={{ transform: `scale(${scale})` }} />
    </div>
  );
};
