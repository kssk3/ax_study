# Voice-mail local MVP

The TypeScript Fastify API accepts a WAV recording or a typed memo. The Vite frontend shows the result and the history of the LangGraph workflow. The default demo uses bundled sample audio, deterministic text extraction and simulated dispatches.

## Install

The commands below use Node 24 and npm 11. Run both installs from the directory containing this README. The root lockfile covers the backend workspace. The frontend has its own lockfile.

```sh
npm ci
npm ci --prefix frontend
```

## Run in two terminals

From the project directory in the first terminal, start the backend in demo mode with memory storage on loopback port 3001.

```sh
env -u GEMINI_API_KEY -u VOICE_MAIL_DATABASE_URL -u VOICE_MAIL_FIXTURE_DIR \
  VOICE_MAIL_AUDIO_MODE=fake VOICE_MAIL_DRAFT_MODE=fake VOICE_MAIL_PORT=3001 \
  npm run start --workspace @voice-mail/backend
```

From the same directory in the second terminal, start the frontend with Vite proxying to the backend.

```sh
VOICE_MAIL_API=http://127.0.0.1:3001 npm run dev --prefix frontend -- --host 127.0.0.1 --strictPort
```

Open `http://127.0.0.1:5173` and try these cases with distinct thread IDs.

| Input | Expected result |
| --- | --- |
| Text: `서지아 님께 2026년 12월 9일까지 회의 안건 초안을 검토하고 의견을 회신해 주세요.` | Simulated dispatch with the recipient and date shown in history. |
| WAV: `evaluation/fixtures/known-recipient.wav` | Simulated dispatch. Submitting the same WAV with the same ID returns the existing result. |
| WAV: `evaluation/fixtures/missing-recipient.wav` | The app shows the available transcript and asks for a recipient. Answer `받는 사람은 서지아입니다.` to continue the same run. |
| WAV: `evaluation/fixtures/noisy-recipient.wav` | The demo simulates one inconclusive reanalysis, shows the partial transcript, and asks for the recipient. After two incomplete answers it stays on review hold. |

In Gemini mode, a successful audio analysis that leaves essential information uncertain triggers one focused reanalysis of the same recording. If it stays uncertain or conflicts with known information, the app asks for a typed answer. Contact creation and simulated dispatch wait until enough information is confirmed. After two incomplete clarification answers, the run stays on review hold.

The API accepts multipart `thread_id` plus one of `audio` or `text`. JSON uses `thread_id` plus either `text` or `file_path` pointing to a WAV in the server's fixture directory. Read pending and completed history at `GET /v1/voice-mail/:thread_id/history`. To answer a pending question, send `{ "text": "...", "questionId": "..." }` to `POST /v1/voice-mail/:thread_id/clarify`. Use the ID in the question when available. Read the server audio mode at `GET /v1/voice-mail/config`.

Memory storage resets when the backend stops. For persistent local storage, set `VOICE_MAIL_DATABASE_URL` and use a PostgreSQL 17 instance reserved for this project. End the local servers with Ctrl+C in their own terminals.

## Checks without model calls

```sh
env -u GEMINI_API_KEY npm test --workspace @voice-mail/backend
npm run typecheck --workspace @voice-mail/backend
env -u GEMINI_API_KEY npm test --prefix frontend
npm run typecheck --prefix frontend
npm run build --prefix frontend
```

Set `VOICE_MAIL_TEST_DATABASE_URL` to a disposable PostgreSQL 17 instance before running backend tests to include the database cases. Without it, the database cases are skipped. Use the bundled files and mocked provider responses for acceptance checks.

## Scope and limitations

The local handoff covers the backend and frontend. A simulated dispatch records the output without sending it to a real mailbox. The default demo uses fixture responses for audio and a limited rule set for text. Provider tests use mocked responses. Real voice recognition in noisy recordings requires separate verification. Legacy rows without the original WAV hash cannot prove input attribution in the documented same-output edge case. Full production deployment, multi-server behavior, and MCP are outside this handoff.
