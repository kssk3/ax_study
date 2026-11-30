import React from "react";
import { Composition } from "remotion";
import { ReviewVideo } from "./Video";
import { FPS } from "./content";
import { TOTAL_FRAMES } from "./timeline";
import { RagVideo } from "./rag/RagVideo";
import { FPS as RAG_FPS } from "./rag/content";
import { TOTAL_FRAMES as RAG_FRAMES } from "./rag/timeline";
import { SAMPLE_FRAMES, TemplateSample } from "./template/TemplateSample";
import { ALL_KEYS, ProjectFlow, durationOf } from "./full/ProjectFlow";
import { EmbeddingFlowVideo, TOTAL_FRAMES as EMBED_FRAMES } from "./concept/ConceptVideo";
import { HybridRerankVideo, TOTAL_FRAMES as HYBRID_FRAMES } from "./hybrid/HybridVideo";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="ProjectFlowVideo" component={ProjectFlow} durationInFrames={durationOf(ALL_KEYS)} fps={30} width={1920} height={1080} defaultProps={{ keys: ALL_KEYS, showProgress: true }} />
    {ALL_KEYS.map((k, i) => (
      <Composition key={k} id={`ch${String(i).padStart(2, "0")}-${k}`} component={ProjectFlow} durationInFrames={durationOf([k])} fps={30} width={1920} height={1080} defaultProps={{ keys: [k], showProgress: false }} />
    ))}
    <Composition id="TemplateSample" component={TemplateSample} durationInFrames={SAMPLE_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="RagFlowVideo" component={RagVideo} durationInFrames={RAG_FRAMES} fps={RAG_FPS} width={1920} height={1080} />
    <Composition id="ReviewVideo" component={ReviewVideo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1920} height={1080} />
    <Composition id="EmbeddingFlowVideo" component={EmbeddingFlowVideo} durationInFrames={EMBED_FRAMES} fps={30} width={1920} height={1080} />
    <Composition id="HybridRerankVideo" component={HybridRerankVideo} durationInFrames={HYBRID_FRAMES} fps={30} width={1920} height={1080} />
  </>
);
