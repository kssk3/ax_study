import React from "react";
import { Composition } from "remotion";
import { EvalFlow, TOTAL_FRAMES } from "./EvalFlow";

export const Root: React.FC = () => (
  <Composition
    id="EvalFlow"
    component={EvalFlow}
    durationInFrames={TOTAL_FRAMES}
    fps={30}
    width={1280}
    height={720}
  />
);
