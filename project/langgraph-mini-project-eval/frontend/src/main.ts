import { BrowserAudioRecorder } from "./adapters/audio/BrowserAudioRecorder.js";
import { HttpVoiceMailApi } from "./adapters/http/HttpVoiceMailApi.js";
import { VoiceMailService } from "./application/VoiceMailService.js";
import { App } from "./ui/App.js";
import "./styles.css";

// Composition root. Relative base URL: Vite proxies /v1 to the mock or backend.
// The demo banner follows the backend's GET /v1/voice-mail/config audioMode; no env flag.
const root = document.getElementById("app");
if (!root) throw new Error("#app missing");
new App(
  root,
  new VoiceMailService(new HttpVoiceMailApi(import.meta.env.VITE_API_BASE ?? "")),
  undefined,
  new BrowserAudioRecorder(),
);
