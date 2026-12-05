import { resolve } from "node:path";
import { GeminiAudioAnalyzer } from "../adapters/outbound/gemini/GeminiAudioAnalyzer.js";
import { GeminiDraftQuality } from "../adapters/outbound/gemini/GeminiDraftQuality.js";
import { GeminiTextAnalyzer } from "../adapters/outbound/gemini/GeminiTextAnalyzer.js";
import { buildVoiceMailApp, type VoiceMailAppOptions } from "./httpApp.js";
import { buildPostgresVoiceMailApp } from "./postgresApp.js";

const port = Number(process.env.VOICE_MAIL_PORT ?? "3001");
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid VOICE_MAIL_PORT.");

const localOrigins = ["localhost", "127.0.0.1"].flatMap((host) =>
  [3000, 5173].map((webPort) => `http://${host}:${webPort}`),
);
const options: VoiceMailAppOptions = {
  fixtureDirectory: resolve(process.env.VOICE_MAIL_FIXTURE_DIR ?? resolve(import.meta.dirname, "../../../evaluation/fixtures")),
  webOrigins: process.env.VOICE_MAIL_WEB_ORIGIN?.split(",").map((origin) => origin.trim()) ?? localOrigins,
  dispatchLog: console.log,
  logger: true,
};

const audioMode = process.env.VOICE_MAIL_AUDIO_MODE ?? "fake";
const draftMode = process.env.VOICE_MAIL_DRAFT_MODE ?? audioMode;
if (audioMode !== "fake" && audioMode !== "gemini") throw new Error("Invalid VOICE_MAIL_AUDIO_MODE.");
if (draftMode !== "fake" && draftMode !== "gemini") throw new Error("Invalid VOICE_MAIL_DRAFT_MODE.");
options.audioMode = audioMode === "fake" ? "demo" : "gemini";
if (audioMode === "gemini" || draftMode === "gemini") {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is required for Gemini mode.");
  const model = process.env.VOICE_MAIL_GEMINI_MODEL ?? "gemini-3.5-flash-lite";
  if (audioMode === "gemini") {
    options.analyzer = new GeminiAudioAnalyzer(key, model);
    options.textAnalyzer = new GeminiTextAnalyzer(key, model);
  }
  if (draftMode === "gemini") {
    const quality = new GeminiDraftQuality(key, model);
    options.critic = quality;
    options.refiner = quality;
  }
}

const databaseUrl = process.env.VOICE_MAIL_DATABASE_URL;
const app = databaseUrl ? await buildPostgresVoiceMailApp(options, databaseUrl) : buildVoiceMailApp(options);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void app.close().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  });
}

try {
  await app.listen({ host: "127.0.0.1", port });
} catch (error) {
  await app.close();
  throw error;
}
