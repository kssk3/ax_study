import { defineConfig } from "vitest/config";

// The browser always calls relative /v1/... paths. During development Vite
// proxies them to the mock (default) or to Earth's backend:
//   VOICE_MAIL_API=http://localhost:3000 npm run dev
const apiTarget = process.env.VOICE_MAIL_API ?? "http://localhost:8787";

export default defineConfig({
  server: {
    port: 5173,
    proxy: { "/v1": { target: apiTarget, changeOrigin: true } },
    // Dev only: lets a manual browser check fetch the shared sample WAVs.
    fs: { allow: [".", "../evaluation/fixtures"] },
  },
  test: {
    environment: "node",
  },
});
