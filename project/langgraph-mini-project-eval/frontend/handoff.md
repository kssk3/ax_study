# Frontend handoff (Mars)

Updated 2026-12-04 KST · Worktree `voice-mail-frontend`, detached at `68b714542287733c439d9ee5403081dcb5934b2d` · **Uncommitted** (no commit, push, merge, or deploy was made)

## Status

**Stage 8 (mock-only): A8.1 mock parity and A8.2–A8.3 are done in `frontend/`, 48 tests pass — see the Stage 8 section.** Earlier, **latest (10:58 KST): policy A passed in the browser with the fixed-score backend (3/5, 2 revisions, note, `send_email`, GET match). With real Gemini, the original WAV was now correctly held as `recipient_unknown` (서재아, unverified), but an intermittent HTTP 500 still occurred once on `missing-recipient.wav`.** See the revalidation round below. **Browser checks against the running local backend PASSED in both in-memory mode and PostgreSQL mode, including a backend restart** (see the PostgreSQL restart round below). The first round ran in fixture-audio, in-memory mode. The browser uploaded both WAV fixtures with fresh thread IDs. Simulated send, missing-recipient hold, exact replay, 409, and 404 all showed correctly, and each card matched a direct `GET` of the same thread. One connection defect was reproduced: the 10 MiB limit's 413 response was shown as "서버 오류" (server error). It was fixed in `frontend/` and verified again on screen. A browser check with native Gemini audio has not been run.

The earlier mock-only slice is unchanged apart from that fix. The browser can upload a WAV, show a simulated send or a review hold, show input, file-too-large, conflict, not-found, server, and network errors, and look up history by `thread_id`. The binding contract is in the [shared handoff](/Users/kssk3-/Documents/kant/ax_study/project/langgraph-mini-project-eval/handoff.md).

## Stage 8 — A8.1 mock parity, A8.2 history ownership, A8.3 config and transient errors (2026-12-04, mock-only)

Start source matched `local-mvp/start.sha256` (19 frontend files). RED first, then fixes. Gemini calls: 0. Report: [frontend.md](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/local-mvp/reports/frontend.md).

| Item | Change | Files |
| --- | --- | --- |
| A8.2 slow upload A, then manual lookup B | `submit()` records its history sequence at start. After A succeeds, it always renders A's upload card, but it sets the history input and runs the automatic lookup only when no newer history intent happened. A new upload also clears an old history error. | `src/ui/App.ts` |
| A8.3 audio mode | New port method `config()` → `GET /v1/voice-mail/config`. `VoiceMailService.loadAudioMode()` accepts only `demo` or `gemini`. `App.ready` shows the demo banner for demo, nothing for gemini, and a `#mode-unknown` notice "음성 모드를 확인할 수 없습니다…" on failure or an invalid value. `VITE_DEMO_MODE` was removed. | `src/application/ports.ts`, `src/application/VoiceMailService.ts`, `src/domain/VoiceMail.ts`, `src/adapters/http/HttpVoiceMailApi.ts`, `src/ui/App.ts`, `src/main.ts`, `src/styles.css` |
| A8.3 429 and 503 | New kinds `rate_limited` ("요청 한도 초과") and `unavailable` ("모델 일시 사용 불가"), with " · 잠시 후 다시 시도하세요. 자동으로 다시 요청하지 않습니다." No automatic retry (tested: one POST per click). 500, 413 and 409 are unchanged. | same |
| A8.1 mock | `/config` → `{"audioMode":"demo"}`. A malformed or 129-character ID gives 400 `invalid_input` on GET and POST (previously GET 404, POST `invalid_thread_id`). A well-formed absent ID gives 404 `thread_not_found`. New prefixes `ratelimit*` → 429 `model_rate_limited` and `unavailable*` → 503 `model_unavailable`. | `mock/server.ts` |

Checks: `npm test` 48 passed (RED before the fix: 11 failed, 36 passed), `npm run typecheck` exit 0, `npm run build` exit 0 and `dist/` removed. Browser on the mock (3 s delay): demo banner from config, upload A plus manual B → result A and history B, plain upload auto-lookup, 429 message. The mock and Vite processes that were started here were stopped.

## Review Medium items on the frontend, mock-only (2026-12-04)

**Requester rule from now on: do not call the voice model for verification. Use the mock API and tests. The free Gemini tier has usage limits.** This round made **zero** Gemini calls and did not start any backend.

| Review item | Change (test-first: 6 new tests failed, then passed) | Files |
| --- | --- | --- |
| Medium 4 — a stale history response could overwrite a newer upload's history | Every lookup takes a sequence number. An upload also advances the sequence. A late success **or** error from an older lookup is ignored, so it cannot replace the panel, set the history error, or change the upload phase. | `src/ui/App.ts`, `test/ui.test.ts` (deferred fake API: A pending → upload B → A resolves or fails late → panel stays on B) |
| Medium 5 — thread_id rule mismatch (UI 64 chars, API 128 chars with a first-char rule) | The UI, service, and mock now use the backend's exact rule `^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$`. Both inputs use `maxlength="128"`, with a clearer error message. | `src/domain/VoiceMail.ts`, `src/application/VoiceMailService.ts`, `mock/server.ts`, `src/ui/App.ts`, `test/view.test.ts`, `test/contract.test.ts` |
| Medium 2 — demo mode looked like real analysis (frontend part) | `App` option `demoMode` shows a banner: "데모 모드 · … 올린 녹음을 실제로 분석한 결과가 아닙니다". `main.ts` turns it on with `VITE_DEMO_MODE=true`. | `src/ui/App.ts`, `src/main.ts`, `src/styles.css`, `test/ui.test.ts` |

- Checks: `npm run typecheck` exit 0, `npm test` **33 passed** across 4 files, `npm run build` exit 0. Browser check against the mock with `VITE_DEMO_MODE=true`: the banner is shown, a 126-char thread ID went through upload and history (4 steps), and `-bad` was rejected locally with the new message. The mock and Vite processes were stopped.
- Limits and handoff:
  - The demo banner is a **build/dev flag**, not read from the backend. The API has no mode field, so a mismatch (flag off while the backend is in fake mode) is still possible. A durable fix needs a contract decision, for example a `mode` field or a `GET /v1/meta` route. **Owner: Scope Writer for the contract, Earth for the backend part**, which also restricts the fixture analyzer to registered samples.
  - The other open Medium items (date-format 500, invalid PCM header) and the Gemini 503→500 mapping are backend work (Earth).
- ~~Run the frontend against the fake-mode backend as `VITE_DEMO_MODE=true VOICE_MAIL_API=http://127.0.0.1:3001 npm run dev`.~~ Superseded in stage 8: use `VOICE_MAIL_API=http://127.0.0.1:3001 npm run dev`; the banner comes from the backend config.

## Revalidation after Earth's fix and policy A (2026-12-04, 10:57–10:58 KST)

**Result: policy A PASS in the fixed-score backend mode. Original WAV PASS as a correct hold (`recipient_unknown`, no 500). Comparison WAV PASS. Missing-recipient WAV PASS on 2 of 3 Gemini attempts. One browser attempt returned HTTP 500, so an intermittent 500 still exists in Gemini mode.** No frontend code changed.

### Setup

- Earth's endpoints, both expiring at 11:00:47 KST and cleaned up by Earth: `http://127.0.0.1:54061` with real Gemini audio, critique, and rewrite plus temporary PostgreSQL; `http://127.0.0.1:54062` with fixture audio, fixed scores `[3,3,3]`, and a separate temporary PostgreSQL. Before uploading, both returned 404 `thread_not_found` for a probe thread.
- Mars's processes: `VOICE_MAIL_API=http://127.0.0.1:54061 npx vite --port 5173` (Gemini), `VOICE_MAIL_API=http://127.0.0.1:54062 npx vite --port 5174` (fixed score), and a read-only CORS file server on `127.0.0.1:8791` for `/Users/kssk3-/OpenBot/Shared/voice-mail-step3-browser-20r1v5ny/`. All three were stopped at 10:58 KST. No key was handled.
- The browser was OpenBot Chrome, with WAV bytes attached to the real file input. GET was run with `curl` against the same backend and the same thread ID.

### Observations

| Mode | Sample | Thread | Screen | GET | Verdict |
| --- | --- | --- | --- | --- | --- |
| Fixed score `[3,3,3]` (:54062) | `known-recipient-clarified.wav` | `a-clar-mx8c2nsu` | 모의 발송 완료 with the note "품질 기준(4점) 미달 · 보완 2회 한도에 도달해 발송됨 (과제 Step 3 규칙)", 서지아 <jia.seo@example.com>, 3 / 5, 보완 2회, 8 steps ending in `send_email`. The body keeps "회신 기한: 2026-12-09". | 200 `simulated_sent`, score 3, rev 2, the same 8 steps | **PASS — policy A** |
| Fixed score (:54062) | `missing-recipient.wav` | `a-miss-mx8c2nsu` | 검수 보류, "음성에서 수신자를 찾지 못함", no send | 200 `needs_review` `recipient_missing`, 2 steps | PASS |
| Gemini (:54061) | `known-recipient.wav` (**original**) | `g-orig-mx8c2nsu` | 검수 보류, "주소록에 없는 수신자", 수신자 "**서재아 (인식된 이름 · 주소 미확인)**", 마감 2026-12-09, 채점 전, no send | 200 `needs_review` `recipient_unknown`, name 서재아, email null, 2 steps | **PASS as a hold.** No 500 this time. Name recognition is still wrong, so the original does **not** reach a simulated send. |
| Gemini (:54061) | `known-recipient-clarified.wav` (**comparison**) | `g-clar-mx8c2nsu` | 모의 발송, 서지아, 2026-12-09, **5 / 5, 보완 0회**, Gemini draft and feedback | 200 `simulated_sent`, score 5, rev 0, 4 steps | PASS (comparison only). Gemini passed on the first try, so this is **not** evidence for the 2-revision policy. |
| Gemini (:54061) | `missing-recipient.wav` | `g-miss-mx8c2nsu` | "서버 오류 (HTTP 500)" | 404, nothing stored | **FAIL (intermittent 500)** |
| Gemini (:54061) | `missing-recipient.wav`, retry via direct API `curl` | `g-miss2-mx8c2nsu` | — | 200 `needs_review` `recipient_missing` | PASS |
| Gemini (:54061) | `missing-recipient.wav`, browser retry | `g-miss3-mx8c3txx` | 검수 보류, "음성에서 수신자를 찾지 못함" | 200 `needs_review` `recipient_missing` | PASS |

### Limits and handoff

- Policy A was verified only with the fixed-score test backend. A live Gemini run that needs two rewrites was not observed.
- **The intermittent HTTP 500 (`processing_failed`) in Gemini mode is not fixed.** Earlier it hit the original WAV twice. This round it hit `missing-recipient.wav` once out of three tries, while the original WAV passed. That points to a provider-side or timing failure, not to a particular file. **Owner: Earth.** Check the backend log for thread `g-miss-mx8c2nsu` around 10:57:40 KST. If the failure is transient, consider a retry or a clearer error code such as 502/503, so the UI can say "모델 응답 실패, 다시 시도". The frontend currently shows it as a server error, which is correct for 500.
- The original WAV's name misrecognition (서지아 → 서재아) remains a model/audio issue. The UI now labels it clearly as unverified.
- PostgreSQL restart was not repeated this round. It was verified earlier with fixture audio.

## Live Gemini + PostgreSQL browser round (2026-12-04, 10:45–10:46 KST)

**Result: comparison WAV PASS, missing-recipient WAV PASS, original WAV FAIL (HTTP 500, reproduced twice).** No frontend code changed in this round.

### Setup

- Endpoint prepared by Earth: `http://127.0.0.1:53442`, Gemini audio, critique, and rewrite (`gemini-3.5-flash-lite`, per Earth's report) with an isolated temporary PostgreSQL 17. Expiry 10:48:54 KST, auto-cleanup by Earth. Mars did not start, stop, or configure this backend and did not handle any key.
- Real-API check before uploading: `curl http://127.0.0.1:53442/v1/voice-mail/mars-probe-x/history` returned 404 `thread_not_found`, and the same through the Vite proxy.
- Mars's processes: `VOICE_MAIL_API=http://127.0.0.1:53442 npx vite --port 5173 --strictPort` in `frontend/`, and a temporary read-only CORS file server on `127.0.0.1:8791` for `/Users/kssk3-/OpenBot/Shared/voice-mail-browser-35huzdyp/`. The Vite dev server cannot read that folder. Both were stopped at 10:46 KST.
- Browser: OpenBot Chrome. WAV bytes were attached to the real file input and submitted with the 처리 시작 button.

### Observations (screen vs `GET /v1/voice-mail/<thread>/history`)

| Sample | Thread | Screen | GET | Verdict |
| --- | --- | --- | --- | --- |
| `known-recipient-clarified.wav` (**comparison recording, not the original fixture**) | `gem-clar-mx8bnj9q` | 모의 발송 완료, 서지아 <jia.seo@example.com>, 마감 2026-12-09, **5 / 5**, **보완 0회**, 기존 연락처 사용. Gemini-written subject "[검토 요청] 회의 초안 건에 대한 의견 회신 부탁드립니다" and Gemini feedback text. Steps `process_audio → sync_contacts → critique_draft → send_email`. About 11 s. | 200, identical fields, draft, feedback, and steps | **PASS** (comparison only) |
| `missing-recipient.wav` (original fixture) | `gem-miss-mx8bnj9q` | 검수 보류, 사유 "음성에서 수신자를 찾지 못함", 수신자 없음, 마감 2026-12-09, 채점 전. Steps `process_audio → sync_contacts`. No invented address, no send. | 200, `needs_review`, `recipient_missing`, null recipient and contact change, same steps | **PASS** |
| `known-recipient.wav` (**original fixture**) | `gem-orig-mx8bnj9q` | "서버 오류 (HTTP 500): The server could not complete the request." | 404, nothing stored | **FAIL** |
| `known-recipient.wav` retry | `gem-orig2-mx8boaqt` | Same HTTP 500 after about 4.6 s | 404 | **FAIL, reproduced** |

### What this shows

- Real Gemini scores and drafts reach the screen unchanged. The screen matched GET for every successful thread. The PostgreSQL-backed history was served by Earth's endpoint. Mars did not restart it this round; the restart check was the earlier fixture-audio round.
- A rewrite step was **not exercised live**. The only scored run got 5/5 on the first pass, so no `refine_draft` appeared. The rewrite path is covered by mock and backend tests only.
- The expected behavior for the original WAV was a review hold, with 서재아 shown as "인식된 이름 · 주소 미확인" and `recipient_unknown`. Instead, the backend returned 500 `processing_failed` both times, so that label could not be observed live. The cause is on the backend side and not visible from the frontend. It needs Earth's server log for these two thread IDs. This is a regression from Earth's earlier live run, where the same file produced `recipient_unknown`.
- Policy A (send at the limit) was not part of this endpoint, per Earth's report.

### Next checks

1. Earth: find the 500 for `gem-orig-mx8bnj9q` and `gem-orig2-mx8boaqt` (original `known-recipient.wav`) in the backend log. The expected outcome is `needs_review` with `recipient_unknown`, or `simulated_sent` if the name is read correctly. It should never be 500.
2. After that fix and the backend switch to policy A, rerun this browser round with the original WAV first. Also run one case that forces a rewrite, to see `refine_draft` and the limit note live.

## Policy A applied on the frontend (2026-12-04)

**The requester chose policy A** (PROJECT.md Step 3): after two revisions, the run is sent as a simulated send even if the score is still below 4. The frontend and mock now follow A. The backend policy switch is Earth's change and is not part of this worktree. Earth's latest report still described the `needs_review` default.

- `mock/server.ts`: `review*` threads now return `simulated_sent`, `stopReason: null`, score 3, 2 revisions, and steps ending in `send_email`.
- `src/domain/VoiceMail.ts`: new `ResultView.limitNote` for a simulated send whose score is below 4. The card shows "품질 기준(4점) 미달 · 보완 2회 한도에 도달해 발송됨 (과제 Step 3 규칙)", so a below-threshold send is not mistaken for a passing one. The `quality_not_met` label is kept for compatibility, in case a backend still returns a hold.
- `src/ui/App.ts` and `src/styles.css`: render the note (`.limit-note`).
- Tests written first, failing 4, then passing: `test/contract.test.ts` (exhaustion now expects A, with 8 ordered steps), `test/view.test.ts`, and `test/ui.test.ts`.
- Checks: `npm run typecheck` exit 0, `npm test` **26 passed** across 4 files, `npm run build` exit 0. A browser check against the mock (thread `review-a-mx8bjp60`) showed the note, 3 / 5, 2회, and 8 steps ending in `send_email`. The mock and Vite processes were stopped afterwards.
- Next check: once Earth switches the backend to A, run the live browser check with Gemini drafts and compare one below-threshold thread with `GET`.

## PostgreSQL restart round (2026-12-04)

**PASS.** The browser matched the API before and after a backend restart against the same PostgreSQL database. The exact replay after restart kept one simulated-dispatch row. Two frontend display fixes were added test-first. Gemini mode was not run because the Gemini key is saved only for Earth.

### Commands

```bash
# Temporary database, removed afterwards (--rm)
docker run -d --rm --name mars-voice-pg -e POSTGRES_PASSWORD=<local-only> -e POSTGRES_DB=voice_mail \
  -p 127.0.0.1:55433:5432 postgres:17

# Backend worktree: run only, no edits. Fixture audio, PostgreSQL storage.
cd /Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-backend/project/langgraph-mini-project-eval
env -u VOICE_MAIL_AUDIO_MODE -u GEMINI_API_KEY VOICE_MAIL_PORT=3001 \
  VOICE_MAIL_DATABASE_URL=postgres://postgres:<local-only>@127.0.0.1:55433/voice_mail \
  npm run start --workspace @voice-mail/backend

cd frontend && VOICE_MAIL_API=http://127.0.0.1:3001 npm run dev
```

### Observations

| Step | Thread | Browser | API / DB | Result |
| --- | --- | --- | --- | --- |
| Upload known WAV | `pg-known-mx8b94jr` | Simulated send, 서지아 <jia.seo@example.com>, 2026-12-09, 4 / 5, 0 revisions. Four steps ending in `send_email`. | — | PASS |
| Upload missing WAV | `pg-missing-mx8b94jr` | Review hold "음성에서 수신자를 찾지 못함". Two steps, no send. | — | PASS |
| Different audio, same thread | `pg-known-mx8b94jr` | 409 "thread_id 충돌". The result **and history panels were cleared** (new fix). | — | PASS |
| Kill the backend process, restart it with the same DB | — | — | New process listening on :3001 | — |
| History lookup after restart | both threads | Same final cards and same step lists as before the restart | `GET` 200: same `status`, `stopReason`, recipient, and draft | PASS |
| Exact replay after restart | `pg-known-mx8b94jr`, known WAV | Same simulated-send card | `voice_mail_simulated_dispatches` has **1 row** (`sim-pg-known-mx8b94jr`) | PASS |

### Frontend fixes in this round

- **Unresolved recognized name.** With live Gemini, Earth observed that `서지아` was heard as `서재아`. The result then has `recipientName: "서재아"`, `recipientEmail: null`, and `recipient_unknown`. The card used to show just "서재아", which looks like a confirmed recipient. It now shows "서재아 (인식된 이름 · 주소 미확인)" next to the reason "주소록에 없는 수신자". Changed in `src/domain/VoiceMail.ts` (`ResultView.recipientLabel`) and tested in `test/view.test.ts` (new).
- **Stale history after a failed submit.** A new submit now clears the history panel as well as the result card. Changed in `src/ui/App.ts` and tested in `test/ui.test.ts`.
- The backend's stop reasons (`recipient_missing`, `recipient_unknown`, `recipient_ambiguous`, `recipient_conflict`, `recipient_email_invalid`, `quality_not_met`) and error codes (`invalid_input`, `audio_too_large`, `payload_too_large`, `thread_not_found`, `thread_conflict`, `processing_failed`) were read from the backend source. Every one already has a frontend label or mapping.

## Live backend round, fixture audio and memory (2026-12-04)

### Commands

```bash
# Backend worktree: run only. No edits, no install. Its node_modules were already present.
cd /Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-backend/project/langgraph-mini-project-eval
env -u VOICE_MAIL_DATABASE_URL -u VOICE_MAIL_AUDIO_MODE -u GEMINI_API_KEY VOICE_MAIL_PORT=3001 \
  npm run start --workspace @voice-mail/backend        # "Server listening at http://127.0.0.1:3001"

# Frontend worktree
cd frontend
VOICE_MAIL_API=http://127.0.0.1:3001 npm run dev       # Vite on :5173, /v1 proxied to :3001

curl -s http://127.0.0.1:3001/v1/voice-mail/<thread_id>/history   # API comparison
```

Ports 3001 and 5173 were free before start. The browser was OpenBot Chrome at `http://localhost:5173/`. Files were attached to the real `<input type=file>` through `DataTransfer`, using the bytes of `evaluation/fixtures/*.wav`.

### Observations

| Check | Thread | Screen | Direct GET of the same thread | Result |
| --- | --- | --- | --- | --- |
| Known recipient | `live-known-mx8akktd` | "모의 발송 완료 (실제 메일 아님)", 서지아 <jia.seo@example.com>, 마감 2026-12-09, 4 / 5, 보완 0회, 기존 연락처 사용, subject "회의 안건 초안 검토 요청". History steps `process_audio → sync_contacts → critique_draft → send_email`. | 200, `status: simulated_sent`, identical recipient, due date, score, revisions, subject, body, feedback, and `contactChange: matched`. Same four steps in the same order. | PASS |
| Missing recipient | `live-missing-mx8akktd` | "검수 보류", reason "음성에서 수신자를 찾지 못함", 수신자 없음, 채점 전, 보완 0회. Steps `process_audio → sync_contacts`, with no `send_email`. | 200, `needs_review`, `stopReason: recipient_missing`, null recipient, score, and contact change. Same two steps. | PASS |
| Exact replay | `live-known-mx8akktd`, same WAV | Same simulated-send card as the first upload | Unchanged | PASS |
| Different audio on the same thread | `live-known-mx8akktd` + missing WAV | "thread_id 충돌 (HTTP 409): This thread already has a result for different audio." | n/a | PASS |
| Unknown thread | `live-unknown-mx8akktd` | "기록 없음 (HTTP 404): No result exists for this thread." | 404 `thread_not_found` | PASS |
| Over 10 MiB (11 MiB RIFF/WAVE) | `live-big-mx8akktd` | Before the fix: "서버 오류 (HTTP 413): The audio limit is 10 MiB." After the fix (`live-big2-mx8an88j`): "**파일 크기 초과 (HTTP 413)**: The audio limit is 10 MiB." | GET 404, so no run was stored | Defect reproduced and **fixed** |
| Normal upload after the fix | `live-known2-mx8an950` | Simulated send, four steps | n/a | PASS |

Not observed: the loading line during a live POST. The fixture-mode backend answered before the first poll. The disabled button and loading line are covered by the UI test with a delayed mock.

### Fix (contract-first, `frontend/` only)

The backend returns 413 with code `audio_too_large` (it also has `payload_too_large`). The frontend grouped every other status into "server". Tests were added first and failed (2 failing), then passed after the change.

- `src/application/ports.ts`: new `ApiErrorKind` `too_large`.
- `src/adapters/http/HttpVoiceMailApi.ts`: 413 maps to `too_large`.
- `src/ui/App.ts`: title "파일 크기 초과".
- `mock/server.ts`: returns 413 `audio_too_large` above 10 MiB, like the backend.
- `test/helpers.ts` (`oversizedWav`), `test/contract.test.ts`, `test/ui.test.ts`: 413 cases.

There is no client-side size pre-check. The backend's limit stays the single source of truth.

## Structure and dependency direction

TypeScript, Vite, and plain DOM. There is no UI framework. Dependencies point `ui → application → domain`, and `adapters → application`. `src/main.ts` is the only place where concrete classes are created. `test/architecture.test.ts` checks these import rules.

| Path | Role |
| --- | --- |
| `src/domain/VoiceMail.ts` | Wire types copied from the contract. `ResultView` holds the display rules, such as status labels, stop-reason labels, and score text. Includes thread_id validation. |
| `src/application/ports.ts` | `VoiceMailApi` port and `ApiError` with kinds: `invalid_input`, `too_large`, `not_found`, `conflict`, `server`, `network`. |
| `src/application/VoiceMailService.ts` | Use cases `submit` and `loadHistory`. Checks the thread_id, that a file is present, and that it is a WAV before calling the port. |
| `src/adapters/http/HttpVoiceMailApi.ts` | `fetch` adapter: multipart POST, GET history, and mapping of HTTP status to error kind. |
| `src/ui/App.ts` | DOM controller with `data-phase` states `loading`, `done`, and `error`. Server strings are rendered only through `textContent`. |
| `mock/server.ts` | Contract mock using only Node built-ins. Supports multipart and fixture-relative JSON `file_path`, exact-repeat replay, 409 conflict, 404, 413, and 500. Scenarios are listed at the top of the file. |
| `test/*.test.ts` | Contract tests over real HTTP against the mock, UI tests in happy-dom, `ResultView` label tests, and the import-boundary check. |
| `index.html`, `src/styles.css`, `src/main.ts`, `vite.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json` | App shell and module-local tooling. |

All changes are new files under `frontend/`. Shared files `.gitignore`, `PROJECT.md`, `scope-voice-mail-typescript.md`, and `evaluation/**` still match `../../../voice-mail-eval-baseline.sha256` (`shasum -a 256 -c` OK after this round). Root `package.json` and `package-lock.json` are not present in this worktree and were not created. Nothing in the backend worktree was edited. Files there that changed during this period are Earth's parallel work.

## How to run

```bash
cd frontend
npm ci                      # deps live in frontend/ only
npm run mock                # contract mock on :8787 (MOCK_DELAY_MS=600 by default)
npm run dev                 # http://localhost:5173, proxies /v1 to the mock
VOICE_MAIL_API=http://127.0.0.1:3001 npm run dev   # proxy /v1 to Earth's backend instead
# The demo banner follows the backend's GET /v1/voice-mail/config; VITE_DEMO_MODE is no longer used.
```

## Verification after this round

| Command or check | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm test` | 4 files, **26 tests passed** after policy A (23 after the PostgreSQL round ; 19 after the 413 fix; 18 originally). Expected 409, 413, and 500 console lines are printed. |
| `npm run build` | exit 0. `dist/` was removed afterwards. |
| Live browser against the backend on :3001 | PASS. See the table above. |
| Processes | Only the two processes started here, the backend on :3001 and Vite on :5173, were stopped. Both ports were confirmed free. Temporary logs in `/tmp` were deleted. |

Mock-round coverage is unchanged: every contract field present, history equals the POST result, ordered step names, recipient-missing hold, quality exhaustion hold, exact replay, 409, 400 for non-WAV bytes, 404, 413, 500, network failure, rejection of fixture path escape, local validation, and HTML in server strings rendered as text.

## Real API connection points

1. **Base URL** — The browser calls relative `/v1/...`. The proxy is set with `VOICE_MAIL_API` and was verified against :3001. For direct cross-origin calls, build with `VITE_API_BASE=<origin>`. The backend's CORS allowlist covers localhost and 127.0.0.1 on ports 3000 and 5173. Cross-origin calls are not verified.
2. **Error body** — Confirmed live as `{ error: { code, message } }`. Status mapping: 400/415/422 → input error, 413 → file too large, 404 → not found, 409 → conflict, 429 → rate limited (retry later), 503 → model unavailable (retry later), other → server error.
3. **Field names** — Confirmed live: camelCase result fields, `simulated_sent` and `needs_review`, `contactChange.kind` of `matched`, and `steps[].name`. `created` and the other stop reasons were not observed live.
4. **Long runs** — POST waits for the whole pipeline. There is no client timeout. Gemini-mode latency is unmeasured.

## Open items

- PostgreSQL with a restart: done, PASS. A browser check in **Gemini mode has not been run**, because the Gemini key is saved only for Earth. Run it with the same procedure plus `VOICE_MAIL_AUDIO_MODE=gemini` once Earth or the user provides the key, ideally after the name-recognition recheck.
- Low score after two revisions: **policy A was chosen.** The frontend and mock follow it. The backend switch is pending with Earth, and the live A case has not been browser-checked yet.
- Fixed: a failed submit now clears the previous history panel.
- `vite.config.ts` lets the dev server read `../evaluation/fixtures` (dev only) for manual browser checks. Remove it if it is not wanted.
- `npm install` reported that esbuild's postinstall script was not run. Tests, dev server, and build still work.
- MCP is deferred and was not touched.

## 2026-12-05 — 실시간 녹음, 항목 입력, 필수 정보 안내 (Mars)

- 입력 방식: `음성 녹음`(기본) · `음성 파일` · `항목 입력` · `자유 문장`.
- 녹음: `getUserMedia` + Web Audio로 받은 소리를 브라우저에서 16 kHz 16-bit mono WAV로 바꿔 기존 `POST /process`(multipart `audio`)로 보냅니다. 최대 2분, 0.5초 미만은 거절. 녹음 후 미리 듣기 가능. 파일 이름은 `recording-YYYYMMDDTHHMMSS.wav`.
  - 포트 `AudioRecorder`(application) ← 어댑터 `adapters/audio/BrowserAudioRecorder.ts`. 테스트는 가짜 녹음기를 씁니다.
  - 데모 모드 백엔드는 예시 WAV 3개만 분석하므로 직접 녹음은 400으로 거절됩니다. 녹음 분석은 Gemini 모드 또는 별도 STT가 필요합니다.
- 항목 입력: 받는 사람 이름(필수), 이메일(주소록에 없는 사람이면 필수), 요청 내용(필수), 마감일(선택, 날짜 선택기). 화면에서 검사한 뒤 `이름(이메일) 님께 YYYY년 M월 D일까지 요청` 한 문장으로 만들어 `text`로 보냅니다(`domain/MemoForm.ts`).
- 필수 정보 안내(`MEMO_GUIDE`)를 녹음·항목·자유 문장 화면에 모두 표시합니다.
- 현재 데모 텍스트 분석기의 제약(백엔드): 이름은 한글 2~5자, 요청 문장에 검토·회신·공유·확인·정리·작성·전달 등 업무 동사가 있어야 함. 이 범위 밖이면 `needs_input`으로 되묻습니다.

## 2026-12-05 — "추가 정보 필요" 카드 안내 (Mars)

- `domain/RepromptHelp.ts`의 `explainReprompt(result)`가 `reprompt.missing`과 원문으로 안내를 만듭니다.
  - 지금까지 알아들은 값(받는 사람·이메일·용건·마감일, 없으면 "인식 못함")
  - 항목별 이유와 입력 방법: 괄호 안 값이 이메일이 아님, 영문 이름 미지원, "보내 줘"만 있고 용건 없음, 마감일 불명확, 잡음
  - 사용자 문장으로 만든 예시 답변과 "예시를 답변란에 넣기" 버튼. 이메일 도메인이 없으면 `회사도메인.com` 자리를 선택해 바로 고치게 함.
- "X 보내 줘"는 방향을 지키려고 "X을 전달드리니 확인해 주세요."로 제안합니다.

## 2026-12-05 UI 톤 변경 (토스 글 참고)

- 참고: https://toss.tech/article/ai_contest 의 화면 원칙만 사용. 로고·전용 글꼴·이미지는 쓰지 않음.
- `src/styles.css` 전면 교체: 흰 배경, 테두리 대신 연회색 면, 파랑 주요 버튼, 모서리 카드 20px·입력/버튼 12~14px·배지 6~8px.
- 입력 방식은 분할 버튼, 녹음은 연회색 카드(녹음 중 연빨강), 상태는 연한 색 배지(모의 발송 초록, 추가 정보 주황, 검수 보류 빨강).
- `src/ui/App.ts`는 머리말 문구와 섹션 제목만 변경. 기능과 DOM id/class는 그대로라 테스트 96개 변경 없음.
- 미확인: 휴대폰 크기 화면 실제 확인.
