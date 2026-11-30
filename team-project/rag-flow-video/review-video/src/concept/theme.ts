// Palette and type for the embedding-flow video. Follows the code-motion-graphics visual
// reference (openchallengelist.com/landing): cream background, serif title, mono labels,
// muted pastels, ONE strong accent that marks "now". No shadows, no gradients.
export const C = {
  bg: "#faf9f5",
  ink: "#1f1e1b",
  ink2: "#57544c", // secondary text
  muted: "#8a867c", // mono eyebrows, dim labels
  line: "#e3e0d6",
  card: "#f1eee5",
  accent: "#c8553d", // the only strong colour: current step / chosen item
  accentSoft: "rgba(200,85,61,0.12)",
  pos: "91,124,153", // vector cell, positive value (rgb triplet)
  neg: "181,139,76", // vector cell, negative value
};

// One pastel per phase (progress bar + eyebrow dot).
export const PHASE_COLORS = ["#e8d9a8", "#b9d3c2", "#b7c7e0", "#e6b8a8", "#cdbfe0"];

export const SERIF = `"Source Serif 4", "Noto Serif KR", serif`;
export const SANS = `"Pretendard", "Apple SD Gothic Neo", sans-serif`;
export const MONO = `"JetBrains Mono", Menlo, monospace`;

export const FONT_CSS = [
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css",
  "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&family=Source+Serif+4:wght@600;700&family=Noto+Serif+KR:wght@600;700&display=block",
];

export const FPS = 30;
