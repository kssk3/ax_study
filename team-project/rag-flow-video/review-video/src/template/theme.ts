// Image template tokens, sampled from the user's reference slide (pixel colors).
// `text` follows the user's direction: white at ~90%, not pure white.
export const T = {
  bg: "#131619", // reference background (near-black)
  surface: "#1A2027", // pill / card fill
  line: "#363B44", // pill / card border
  text: "#E4E9EC", // base text, ~90% white (same as the reference pill text)
  muted: "#B9BDC6", // mono eyebrow ("SPEC-DRIVEN DEVELOPMENT")
  accent: "#8FA5FD", // sky blue: the one important thing on each screen
  accentSoft: "rgba(143,165,253,0.14)",
};

export const FONT = `"Pretendard", "Apple SD Gothic Neo", sans-serif`;
export const MONO = `"JetBrains Mono", Menlo, monospace`;

export const FONT_CSS = [
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css",
  "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=block",
];
