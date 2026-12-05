# Voice-mail backend handoff

## Status

The local backend candidate implements the processing and history routes, Gemini audio and draft operations, the approved Step 3 cutoff, and the runtime audio mode endpoint. It is uncommitted in the backend worktree at `68b714542287733c439d9ee5403081dcb5934b2d`. The latest mock-only check passed 72 tests with PostgreSQL enabled and passed TypeScript checking.

The specification is in [PROJECT.md](../PROJECT.md). The [scope](../scope-voice-mail-typescript.md) and [evaluation cases](../evaluation/README.md) describe the broader checks. The binding parallel-integration contract is in the [shared handoff](/Users/kssk3-/Documents/kant/ax_study/project/langgraph-mini-project-eval/handoff.md).

## Start the API for the frontend

Run at the project root in the backend worktree.

```sh
npm ci --include=dev --fetch-retries=0 --no-audit --no-fund
npm run start --workspace @voice-mail/backend
```

The backend listens at `http://127.0.0.1:3001`. The default demo audio mode uses a seeded address book, a fixed Critic score of 4 for resolved contacts, and in-memory persistence. Only the bundled `known-recipient.wav` and `missing-recipient.wav` are accepted by content hash. A different valid WAV in demo mode returns `400 invalid_input`. `GET /v1/voice-mail/config` returns `{"audioMode":"demo"}` in this mode and `{"audioMode":"gemini"}` when native audio is configured. The route does not invoke the model.

In the frontend worktree's `frontend/` directory, point the Vite proxy at this backend:

```sh
VOICE_MAIL_API=http://127.0.0.1:3001 npm run dev
```

To call the backend directly from the browser, build with `VITE_API_BASE=http://127.0.0.1:3001`. The default CORS allowlist covers localhost and 127.0.0.1 on ports 3000 and 5173. Override it with comma-separated origins in `VOICE_MAIL_WEB_ORIGIN`. The backend port is configurable with `VOICE_MAIL_PORT`.

## Observed HTTP example

The socket check selected an available loopback port. These commands use the documented default port.

```sh
curl -sS -F 'thread_id=demo-upload' \
  -F 'audio=@evaluation/fixtures/known-recipient.wav;type=audio/wav' \
  http://127.0.0.1:3001/v1/voice-mail/process

curl -sS http://127.0.0.1:3001/v1/voice-mail/demo-upload/history

curl -sS --json '{"thread_id":"demo-review","file_path":"missing-recipient.wav"}' \
  http://127.0.0.1:3001/v1/voice-mail/process
```

The successful upload returned HTTP 200 and the following result:

```json
{
  "threadId": "demo-upload",
  "status": "simulated_sent",
  "stopReason": null,
  "recipientName": "서지아",
  "recipientEmail": "jia.seo@example.com",
  "subject": "회의 안건 초안 검토 요청",
  "body": "안녕하세요. 2026-12-09까지 회의 안건 초안을 검토하고 의견을 회신해 주세요. 감사합니다.",
  "dueDate": "2026-12-09",
  "score": 4,
  "feedback": "Meets the business-email rules.",
  "revisionCount": 0,
  "contactChange": { "kind": "matched", "name": "서지아", "email": "jia.seo@example.com" }
}
```

GET returned `{ threadId, result, steps }` with the same result and the step names `process_audio`, `sync_contacts`, `critique_draft`, and `send_email` in order. The missing-recipient fixture returned HTTP 200 with `needs_review`, `recipient_missing`, and null recipient and score. The other cases returned `{ error: { code, message } }` with `400 invalid_input`, `404 thread_not_found`, or `409 thread_conflict`.

Use a new `thread_id` for a new recording. A completed thread with the same audio bytes returns its saved result. A different recording on the same completed thread or an overlapping request within one backend process returns 409. The backend accepts RIFF/WAVE up to 10 MiB and checks the structure at intake. JSON `file_path` resolves within the fixture directory, which can be overridden with `VOICE_MAIL_FIXTURE_DIR`. The supplied sample path in JSON is `known-recipient.wav`.

## PostgreSQL and Gemini modes

Set `VOICE_MAIL_DATABASE_URL` to a local test database connection URI before running the same API start command. Startup sets up LangGraph checkpoints, the address book, and the simulated-dispatch table. Use `VOICE_MAIL_TEST_DATABASE_URL` with `npm test` to run the PostgreSQL integration case. Use a test database because the tests create distinct, persistent test records. PostgreSQL durability includes completed workflow history and one simulated-dispatch row per thread. In-flight admission is scoped to one server process.

Set `VOICE_MAIL_AUDIO_MODE=gemini` to enable native audio analysis and model-backed draft review and revision. `VOICE_MAIL_DRAFT_MODE` inherits the audio mode unless supplied explicitly. Set it to `gemini` with fixture audio to isolate quality checks, or to `fake` with native audio to isolate extraction. Provide `GEMINI_API_KEY` through the environment. `VOICE_MAIL_GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`. All three operations validate structured model responses. [Gemini model documentation](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)

The approved Step 3 policy simulates dispatch for a resolved recipient once the draft reaches a passing score or uses its two allowed revisions. Unresolved recipients still stop at address resolution.

## Initial live Gemini verification on 2026-12-04 KST

**Partial.** Gemini handled native WAV and returned structured JSON for both fixtures on two models. The missing-recipient case passed. Both responding models transcribed the expected name `서지아` as `서재아`, so the known-recipient case failed acceptance.

The existing server ran in Gemini mode with memory-backed history on loopback port 3101 or an assigned free port. Each model received the same two checksum-verified synthetic WAV files through the JSON `file_path` POST route, with a fresh thread ID per request. A temporary observer read only selected response fields from the HTTPS call and the backend GET. The account key was loaded from OpenBot's secure storage into the server environment. It was not written to project files or the verification output.

| Requested model | `known-recipient.wav` | `missing-recipient.wav` |
| --- | --- | --- |
| `gemini-3.5-flash-lite` | Gemini returned HTTP 200 and the same model version. It extracted `서재아`, `spokenEmail=null`, “2026년 12월 9일까지 회의 안 초안 검토 및 의견 회신”, and `2026-12-09`. Backend HTTP 200 returned `needs_review` with `recipient_unknown`. | Gemini returned HTTP 200 and the same model version. It returned null for both name and spoken address, extracted “회의 안건 초안 검토 및 의견 회신”, and dated it `2026-12-09`. Backend HTTP 200 returned `needs_review` with `recipient_missing`. |
| `gemini-3.8-flash` | Gemini returned HTTP 503 `UNAVAILABLE` due to high demand. Backend HTTP 500 returned `processing_failed` and history returned 404. | The same HTTP 503, backend HTTP 500, and history 404. |
| `gemini-3.6-flash` | The request reached the adapter's 30-second deadline without an observed provider response. Backend HTTP 500 returned `processing_failed` and history returned 404. | The same time limit, backend HTTP 500, and history 404. |
| `gemini-3.1-flash-lite` | Gemini returned HTTP 200 and the same model version. It extracted `서재아`, `spokenEmail=null`, “회의 안 건 초안 검토 및 의견 회신”, and `2026-12-09`. Backend HTTP 200 returned `needs_review` with `recipient_unknown`. | Gemini returned HTTP 200 and the same model version. It returned null for both name and spoken address, extracted “회의 안건 초안 검토 및 의견 회신”, and dated it `2026-12-09`. Backend HTTP 200 returned `needs_review` with `recipient_missing`. |

In all four HTTP 200 results, GET returned the same result as POST, with `recipientEmail=null`, `contactChange=null`, and only `process_audio` and `sync_contacts` in history. The known-recipient mismatch was already present in the provider JSON. No adapter defect was reproduced. No source code, fixtures, or configuration files were changed in this round. All four locally started server processes exited with code 0 and temporary verification output was removed.

The original `known-recipient.wav` remains the recorded failure and retains its baseline checksum. The later comparison below uses a separately labeled recording of the same fictional request.

## Draft quality and clarified-audio verification on 2026-12-04 KST

Both draft adapters now use the existing application ports. The review asks Gemini to score business tone, clarity, the original request, and deadline on a 1–5 scale. Revision sends the earlier feedback along with the original facts. A nonblank subject and body are required, and the revised body must include the original due-date value when available. LangGraph sends the revised draft to the Critic again before applying the existing quality policy. The Gemini review mode uses the same published response fields and history shape.

| Check | Observed result |
| --- | --- |
| Controlled draft with no date, live `gemini-3.5-flash-lite` via the API workflow | The first review scored **3/5** and identified the missing name and date. The revision restored `서지아`, the request to review and reply, and `2026-12-09`. Re-review scored **5/5**. POST and GET matched with one revision and the history sequence `critique_draft → refine_draft → critique_draft → send_email`. Audio extraction alone was supplied by a fixed test implementation in this check. |
| Clarified synthetic WAV, live Gemini and PostgreSQL via the running server | The model extracted `서지아`, the meeting agenda review and reply request, and `2026-12-09`. The database address book matched `jia.seo@example.com`. The initial draft scored **5/5**, with zero revisions and one simulated dispatch. |
| Original missing-recipient control, live Gemini and PostgreSQL | POST returned `needs_review` with `recipient_missing`, no email, no contact change, and zero simulated dispatches. The Critic was not reached. |
| PostgreSQL restart across real server processes | GET matched POST for both threads, and a new backend process returned both identical histories. SQL counted **1** simulated dispatch on the clarified sample and **0** on the missing-recipient sample. The temporary server processes and database were removed. |
| Automated tests | The seven new cases failed before wiring the adapters. After the changes, `npm run typecheck --workspace @voice-mail/backend` passed. `npm test --workspace @voice-mail/backend` with `VOICE_MAIL_TEST_DATABASE_URL` pointed at temporary PostgreSQL 17 passed all **49** tests across seven files. |

The clarified clip was synthesized with macOS Yuna at 130 words per minute and converted with FFmpeg to mono 16 kHz PCM. The script text was “메일 수신자는 서지아 님입니다. 성은 서, 이름은 지아입니다. 2026년 12월 9일까지 회의 안건 초안을 검토하고 의견을 회신해 달라고 부탁해 주세요.” The generated SHA-256 was `d4515a471debfec63c25d01cec92cbc6c95341c1605cab66ab4c64149ab21ff4`. The comparison file was temporary rather than an overwrite of either baseline fixture. The earlier recognition failure still applies to the original known-recipient clip.

## Original WAV HTTP 500 investigation on 2026-12-04 KST

The previous browser endpoint had expired and its temporary files and logs were gone. The historical evidence is two HTTP 500 `processing_failed` responses and two GET 404 responses for `gem-orig-mx8bnj9q` and `gem-orig2-mx8boaqt`. [Browser evidence](/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-frontend/project/langgraph-mini-project-eval/frontend/handoff.md:11)

Before changing the policy, a new loopback server with `gemini-3.5-flash-lite` and isolated PostgreSQL received the original WAV via multipart POST twice. The SHA-256 of the upload matched the baseline and the audio bytes sent to Gemini. A temporary fetch observer inspected selected response fields, and SQL counted checkpoints and simulated dispatches for each fresh thread.

| Boundary | Observed result on both requests |
| --- | --- |
| Provider response and parsing | Gemini returned HTTP 200 with finish reason `STOP`. The JSON included the required fields, name `서재아`, no spoken address, and due date `2026-12-09`. The adapter accepted both payloads. |
| Business state | POST returned HTTP 200, `needs_review`, and `recipient_unknown`. The email was null. The graph ran `process_audio` and `sync_contacts`, then stopped. |
| PostgreSQL | GET returned HTTP 200. SQL counted four checkpoints and zero simulated dispatches per thread. |

The historical HTTP 500 did not recur, so its failing boundary remains unknown. Neither the decoder nor recognition/address matching rules were changed. The original still misses the exact-name acceptance criterion even though the reproduced runs fail safely into review.

## Approved Step 3 policy A

- With a resolved recipient and fixed scores `[3,3,3]`, the in-memory HTTP test observed a final score of 3, two revisions, and terminal step `send_email`. Replaying the same request returned the original result with three total reviews and one simulated dispatch record.
- The PostgreSQL HTTP test observed the same cutoff, then rebuilt the app against the same database. The saved history and replay matched; no review ran during replay, and SQL counted one dispatch. The missing-recipient test stopped before critique with zero dispatches.
- The policy tests failed on the old default. After changing it, `npm run typecheck --workspace @voice-mail/backend` passed and `npm test --workspace @voice-mail/backend` with `VOICE_MAIL_TEST_DATABASE_URL` set to isolated PostgreSQL 17 passed **51 tests in seven files**. The temporary test database was removed.
- The earlier browser retest separated native-model results from the fixture case with scores `[3,3,3]`. Current regression checks use fixtures and mocks as described below.

## Intermittent missing-recipient HTTP 500 on 2026-12-04 KST

**Observed failure boundary: Gemini audio analysis returned HTTP 503.** The browser recorded HTTP 500 `processing_failed` for `missing-recipient.wav`, thread `g-miss-mx8c2nsu`, around 10:57:40 KST. GET returned 404 for that thread. The next two submissions returned HTTP 200 and `recipient_missing`. [Browser evidence](/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-frontend/project/langgraph-mini-project-eval/frontend/handoff.md:29)

At 11:00:47 KST, before the temporary server cleaned up, a read-only scan extracted the stage and numeric status from its structured log. The 30-second window preceding the failed thread's history lookup contained one local HTTP 500, 25.236 seconds before the GET request. The error on that POST recorded operation `audio analysis` and provider HTTP `503`. The log did not include the POST's multipart thread field, so this correlation uses the unique 500 and the following thread-specific GET. The sanitized fields are preserved here. The original log directory and local listener were gone on the next check.

The adapter rejects non-2xx provider responses before attempting JSON validation. The HTTP error handler turns that exception into `500 processing_failed`. The request did not reach recipient resolution or produce completed history. The GET 404 does not establish whether an initial checkpoint was written. This trace does not establish the provider's underlying reason for 503 or attribute the earlier original-WAV 500s to it. [Gemini adapter](src/adapters/outbound/gemini/GeminiStructuredOutput.ts) · [HTTP handler](src/adapters/inbound/http/voiceMailHttp.ts)

This round checked the saved browser evidence, the live log before expiry, the adapter and error handler, and the preserved WAV checksums. The diagnostic replay budget was unused because a matching live trace survived. Backend source, tests, policy A, retry behavior, and HTTP status mapping were unchanged. The 51-test result above is retained evidence from the policy A round. A further Mars browser check is warranted after a confirmed correction or a change to the API error contract. If that happens, compare the failed upload and same-thread GET, then verify that a successful submission still returns `needs_review` with `recipient_missing`.

## Verification and next checks

| Command or procedure | Result |
| --- | --- |
| `shasum -a 256 -c /Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-eval-baseline.sha256` before editing | 26 copied files matched. |
| `npm ci --include=dev --fetch-retries=0 --no-audit --no-fund` | The final workspace lockfile installed successfully. |
| `npm test` before editing and `npm run typecheck` | 24 tests passed and type checking passed. |
| `npm test` with `VOICE_MAIL_TEST_DATABASE_URL` pointing at an isolated PostgreSQL 17 container | The REST candidate passed 42 tests; the Gemini draft candidate passed 49; the approved Step 3 candidate passed 51. |
| `npm run typecheck` after the HTTP and adapter changes | Passed. |
| `npm run start --workspace @voice-mail/backend` and loopback `curl` | Real socket checks passed for multipart POST, ordered GET history, JSON review, invalid input, and unknown thread. Across two backend processes with the same temporary PostgreSQL database, GET and exact POST matched, different audio returned 409, and SQL counted one dispatch. The temporary PostgreSQL containers and API processes were stopped. |

For the next browser check, use the two bundled demo WAVs and compare each POST result to the corresponding GET history. Check the deterministic Step 3 result with mock scores. Independent review of the latest changes and integration of the separate worktrees remain pending.

## Mock-only backend follow-up

| Contract | Evidence |
| --- | --- |
| Upstream HTTP 429/503 | Mocked responses used to return HTTP 500. They now return `429 model_rate_limited` and `503 model_unavailable` with the existing error envelope. The upstream response body is not exposed. One model attempt per failing request. A caller-initiated same-WAV retry succeeded, and repeating a completed request left the model call count unchanged. |
| Deadline notation | A mock revision using `2026년 12월 9일` for `2026-12-09` used to end the request with 500. It now reaches reevaluation and the final result without rewriting the displayed body. Missing and changed dates still fail validation. The check recognizes full ISO and Korean calendar dates. It does not infer date meaning from other formats or natural-language context. |
| PCM intake | Zero bits per sample, mismatched byte rate and block alignment, and incomplete PCM frames previously reached the analyzer. The HTTP tests now verify `400 invalid_input` and zero analysis calls for all four cases. Valid PCM still reaches an injected non-demo analyzer. |
| Demo input and mode | An unregistered valid WAV previously created a simulated send. It now returns 400 without a completed history or dispatch. The new config route reports the actual server audio mode in the default entrypoint and is covered without a model call for both modes. |

Focused RED runs used `npm test --workspace @voice-mail/backend -- test/gemini-audio.test.ts test/gemini-draft.test.ts` (3 failed, 10 passed) and `npm test --workspace @voice-mail/backend -- test/http.test.ts` (6 failed, 17 passed). Final `npm test --workspace @voice-mail/backend` with `VOICE_MAIL_TEST_DATABASE_URL` pointing to isolated PostgreSQL 17 passed **67 tests in seven files**, zero skipped. The final test command removed `GEMINI_API_KEY` and replaced default `fetch` with a throwing stub, while transport tests injected their responses. `npm run typecheck --workspace @voice-mail/backend` passed. A separate local startup using `node --import tsx backend/src/bootstrap/server.ts` with fake audio and draft modes verified config and matching POST/GET results on a random loopback port. Both the local listener and temporary PostgreSQL were stopped.

The backend did not change the existing thread ID rule, `^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$`. This round made no live model calls. It provides no new evidence about original-WAV name recognition, other upstream statuses, or historical WAV fingerprints. It remains local and uncommitted.

## A8.1 thread ID route alignment

The history path now uses a bounded Fastify limit of 129 so the application can reject the first excessive length with `400 invalid_input` and still accept all valid IDs up to 128 characters. Injection verified matching POST and GET results at 100, 101 and 128 characters, 400 for 129 characters and malformed leading characters, and 404 for a well-formed absent 128-character ID. PostgreSQL also returned the original 128-character result from a fresh app connected to the same database. The PostgreSQL-enabled suite passed 72 tests and type checking passed with zero real model calls. [A8.1 backend report](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/local-mvp/reports/backend.md)

## Changed files

- HTTP input and response boundary: `src/adapters/inbound/http/audioInput.ts`, `src/adapters/inbound/http/voiceMailHttp.ts`.
- LangGraph and driven adapters: `src/adapters/outbound/langgraph/LangGraphVoiceMailWorkflow.ts`, `src/adapters/outbound/fake/FakeAdapters.ts`, `src/adapters/outbound/fake/FixtureAudioAnalyzer.ts`, `src/adapters/outbound/postgres/PostgresVoiceMailRecords.ts`, `src/adapters/outbound/gemini/GeminiAudioAnalyzer.ts`.
- Application and startup: `src/application/ports.ts`, `src/application/ProcessVoiceMail.ts`, `src/application/VoiceMailRequests.ts`, `src/application/VoiceMailSteps.ts`, `src/bootstrap/httpApp.ts`, `src/bootstrap/postgresApp.ts`, `src/bootstrap/server.ts`.
- Verification and dependencies: `test/http.test.ts`, `test/postgres-http.test.ts`, `test/gemini-audio.test.ts`, `package.json`, `../package-lock.json`, and this handoff.
- Draft-quality round: `src/adapters/outbound/gemini/GeminiDraftQuality.ts`, `src/adapters/outbound/gemini/GeminiStructuredOutput.ts`, `src/adapters/outbound/gemini/GeminiAudioAnalyzer.ts`, `src/bootstrap/httpApp.ts`, `src/bootstrap/server.ts`, `test/gemini-draft.test.ts`, and this handoff.
- Step 3 follow-up: `src/domain/QualityPolicy.ts`, `test/domain.test.ts`, `test/workflow.test.ts`, `test/http.test.ts`, `test/postgres-http.test.ts`, and this uncommitted handoff. Source fixtures and frontend files were not edited.
- Mock-only follow-up: `src/adapters/inbound/http/audioInput.ts`, `src/adapters/inbound/http/voiceMailHttp.ts`, `src/adapters/outbound/fake/FixtureAudioAnalyzer.ts`, `src/adapters/outbound/gemini/GeminiDraftQuality.ts`, `src/adapters/outbound/gemini/GeminiStructuredOutput.ts`, `src/application/InvalidAudioInput.ts`, `src/application/VoiceMailModelError.ts`, `src/bootstrap/httpApp.ts`, `src/bootstrap/server.ts`, `test/gemini-audio.test.ts`, `test/gemini-draft.test.ts`, `test/http.test.ts` and this handoff.
- A8.1: `src/adapters/inbound/http/voiceMailHttp.ts`, `test/http.test.ts`, and this handoff.
