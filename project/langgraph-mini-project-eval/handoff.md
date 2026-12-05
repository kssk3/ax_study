# Voice-mail implementation handoff

## Current handoff — 2026-12-04 KST

**Stage 10 local MVP delivered.** Start with the [local handoff](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/local-mvp/LOCAL-HANDOFF.md) and [runnable ZIP](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/local-mvp/voice-mail-local-mvp.zip). The earlier open findings and planned steps below are retained as historical context. The final evidence records the resolved defects and current limitations, including the narrow upload control and historical WAV attribution. Original-WAV live recognition remains unverified. MCP remains deferred.

## Earlier implementation and verification

At the earlier 2026-12-04 KST checkpoint: approved Step 3 policy A passed at the API and browser boundaries. The latest intermittent HTTP 500 has a correlated Gemini audio-analysis HTTP 503 trace. The original WAV's exact-name acceptance remains open. Independent QA passed the repaired history flow. The original storage High was addressed under the tested interruption scenario. The legacy partial-dispatch fix passed independent PostgreSQL QA and scoped change review. Five Medium findings and one Low historical input-attribution risk remain open. Project requirements are in [PROJECT.md](PROJECT.md). The original [scope draft](scope-voice-mail-typescript.md) records broader options for later approval. This handoff records the current two-agent implementation boundary.

## Owners and worktrees

Both worktrees are detached at `68b714542287733c439d9ee5403081dcb5934b2d` of `/Users/kssk3-/Documents/kant/ax_study`. Run project commands in the project directory inside the assigned worktree.

| Owner | Project directory | Write scope and immediate deliverable |
| --- | --- | --- |
| Mars | `/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-frontend/project/langgraph-mini-project-eval` | `frontend/` only. Build a TypeScript browser flow for WAV upload and thread history. Add loading, business-review, and API-error states. Use a local mock HTTP API implementing the contract below until Earth provides a running endpoint. Report in `frontend/handoff.md` in this worktree. |
| Earth | `/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-backend/project/langgraph-mini-project-eval` | `backend/` and backend-required root package/lock changes in this worktree. Continue the copied domain, graph, and tests. First deliver the two REST routes with fake providers and repeatable HTTP checks. Then add native audio and PostgreSQL behind ports, with runnable integration evidence where access is available. Report in `backend/handoff.md` in this worktree. |

MCP feature implementation is deferred. Bug Fixer handles defect reproduction and fixes when there is a separate bug assignment. Scope Writer owns this root handoff and cross-module contract changes. Each owner stays in the assigned worktree. Preserve earlier work and leave delivery local for review and integration.

## Starting point and retained evidence

- The original project already had domain rules, application ports, LangGraph orchestration, fake adapters, and draft tests. Those files were untracked, so Earth received a byte-verified source copy. Mars received the scope, assignment, and evaluation fixtures without backend implementation files.
- The starting-file checksums are in `/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-eval-baseline.sha256`. The original project's files were preserved.
- In the original workspace, `npm run typecheck` exited 0. `npm test` exited 127 because the local `vitest` executable was missing. In Earth's isolated worktree, `npm ci --include=dev --fetch-retries=0 --no-audit --no-fund` exited 0, `npm test` passed 24 tests across 3 files, and `npm run typecheck` exited 0. These checks cover the copied baseline.
- [Evaluation preparation](evaluation/README.md) records two synthetic WAV fixtures and a standalone PostgresSaver check. These are useful test inputs and prior evidence about the library. Earth subsequently reported passing backend API persistence and replay across a restart using PostgreSQL. The subsequent browser and native-audio results are recorded in the verification-round section below.
- The draft code supports an exhaustion policy switch. Preserve the existing default during the initial REST slice. The specification's Step 3 and overview differ on the low-score result after two revisions. Record that choice as pending before declaring that assignment criterion complete.

## HTTP contract for parallel implementation

- `POST /v1/voice-mail/process` accepts multipart `audio` and `thread_id` for browser upload. For the assignment's file-path route input, accept JSON `file_path` and `thread_id` using paths relative to the configured fixture directory and the same workflow. Treat both paths as audio inputs to the application.
- `GET /v1/voice-mail/{thread_id}/history` returns `{ threadId, result, steps }`. POST returns the same `result` directly. `result` includes `threadId`, `status`, `stopReason`, `recipientName`, `recipientEmail`, `subject`, `body`, `dueDate`, `score`, `feedback`, `revisionCount`, and `contactChange`. Nullable fields use JSON null. Steps are ordered from earliest to latest and carry a `name`. Keep model and database internals outside the response.
- Wire statuses are `simulated_sent` (map the domain's `sent`) and `needs_review`. A review outcome is a successful HTTP response with a reason, while invalid input and unknown threads use distinct errors. The UI labels the dispatch as simulated.
- Use `evaluation/fixtures/known-recipient.wav` as the first common sample. Both owners should record the actual request/response example and report any contract conflict early. A single owner updates shared package wiring at integration.

## Implementation status and evidence

| Stage | Status and evidence |
| --- | --- |
| Worktree setup | Complete. Both worktrees use the original Git base. Initial input and source copies were verified by checksum. |
| Frontend | Mars implemented upload, simulated-send and review outcomes, API errors, and history lookup. Mars first checked the browser against a stand-in server, then passed the same flow against the running backend in fixture mode. The corrected 413 UI was verified in the browser; 19 tests, type checking, and the build passed. [Frontend handoff](/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-frontend/project/langgraph-mini-project-eval/frontend/handoff.md) |
| Backend | Earth implemented multipart and fixture-relative JSON POST, history GET, PostgreSQL persistence, and a Gemini audio adapter. Earth recorded 42 passing tests with PostgreSQL enabled, type checking, matching results after restart, and one simulated-dispatch record after replay. Automated Gemini tests substitute the provider response. Separate native-audio calls returned real responses; fixture acceptance was partial. [Backend handoff](/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-backend/project/langgraph-mini-project-eval/backend/handoff.md) |
| Cross-worktree HTTP | Scope Writer loaded the frontend's `HttpVoiceMailApi` in Node, used Vite's `/v1` proxy, and called the running backend with fixture audio and in-memory storage. Both WAV uploads returned the expected outcomes. GET matched each POST, success steps were ordered, exact replay matched, and the adapter mapped 404 `thread_not_found` and 409 `thread_conflict`. Backend readiness was checked before retrying after an initial startup-order error. Both local test processes were stopped. |
| Review and integration | Both worktrees retain uncommitted local changes. Independent review and combined repository integration are pending. |

The backend returned camelCase fields, `steps[].name`, and errors shaped as `{ error: { code, message } }` in the tested cases. The fixture audio mode uses fixed extraction and critique results. The earlier cross-worktree check covers the HTTP adapter from Node. Mars's subsequent check covers browser rendering against the running backend in fixture mode.

## Verification round results

The requester confirmed that the exact model ID is not a grading requirement. Evaluate the extracted fields and the resulting workflow.

| Check | Result |
| --- | --- |
| Mars — browser to running backend | **PASS in fixture-audio, memory mode.** Both WAV outcomes and same-thread history matched, exact replay preserved the result, and 404 and 409 appeared distinctly. An 11 MiB upload returned 413. Mars repaired the frontend mapping to show a file-size error, then verified it again in the browser. The size-limit response created no history. Type check, build, and 19 tests passed. The loading indicator was covered by a delayed mock; the live fixture response was too fast to observe it. [Frontend handoff](/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-frontend/project/langgraph-mini-project-eval/frontend/handoff.md) |
| Earth — native Gemini audio | **Partial; 1 of 2 fixture cases passed.** Gemini 3.5 Flash-Lite and 3.1 Flash-Lite both extracted the request and December 9 deadline. The missing-recipient fixture stayed in review with no address or dispatch. Both models returned `서재아` in provider JSON for the expected name `서지아`. The name could not be resolved and the run stayed in review. The four successful POST responses matched GET. Gemini 3.8 Flash returned provider 503; 3.6 Flash reached the adapter's 30-second timeout. [Backend handoff](/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-backend/project/langgraph-mini-project-eval/backend/handoff.md) |
| Source of the name mismatch | The wrong name already appears in provider JSON. The backend passed that name to address resolution and returned `recipient_unknown`. The original WAV is valid mono PCM at 16 kHz and still matches its baseline checksum. Those checks establish file integrity. Whether the spoken name is acoustically clear has yet to be determined. |
| Explaining critique and revision | Audio extraction creates the first draft. Critique reviews it for missing details, and revision rewrites it using that feedback. If the memo says December 9 and the draft says “reply soon,” revision should put the exact date back. This round left the fixed critic and revision examples and the two-revision cutoff in place. |

## Coordination and next handoff

**Coordinator — Scope Writer (Planets lead).** Consolidate evidence, report the state in the channel, and route each next step. Earth owns the backend. Mars owns the frontend and browser verification.

| Work | State and evidence |
| --- | --- |
| Backend Gemini review and revision | An earlier live model run scored a draft missing its deadline 3/5, restored `2026-12-09` after one rewrite, and rescored the draft 5/5. PostgreSQL preserved the separately tested records after restart. |
| Policy A | **PASS.** Earth verified memory and PostgreSQL using fixed scores `[3,3,3]`: two revisions, final `send_email`, one simulated dispatch after replay, and continued review holds for unresolved recipients. Backend tests: 51 and type check passed. Mars verified the score, two revisions, eight steps, and same-thread GET in the browser against the fixed-score backend. Frontend tests: 26 in the earlier A change; the latest browser round changed no frontend code. |
| Native-audio browser checks | The comparison WAV simulated dispatch at 5/5 without revision. The original WAV returned `recipient_unknown` without sending after Gemini recognized `서재아` for `서지아`. This confirms a safe hold, and exact-name acceptance remains open. The missing-recipient WAV returned `500 processing_failed` once and `recipient_missing` on two retries. The former original-WAV 500 did not recur in the latest round. |
| Remaining reliability issue | Recent thread `g-miss-mx8c2nsu`, approximately 10:57:40 KST. POST returned 500 and GET returned 404. Earth preserved a sanitized provider HTTP 503 trace from the audio-analysis stage, correlated by the unique POST 500 and the following thread-specific GET. The backend maps that provider failure to `500 processing_failed`. The provider's reason and the cause of the earlier original-WAV 500s remain undetermined. [Backend diagnostic evidence](/Users/kssk3-/Documents/kant/ax_study-worktrees/voice-mail-backend/project/langgraph-mini-project-eval/backend/handoff.md:126) |
| Review and integration | Pending. Both worktrees and the original WAV remain preserved. |

Earth completed the focused investigation and recorded the failure boundary. No source code, retry behavior, or response contract changed. The existing A and browser results still apply to their tested modes.

## Separate QA and change review

[QA report](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/reports/qa.md) and [change review](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/reports/change-review.md) cover the same 62-file snapshot in `/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/candidate`. Both completed. The QA ran independently of changes in the implementation worktrees. The code reviewer did a read-only inspection.

- **QA FAIL (7 PASS, 1 FAIL).** After GET 404 for an unknown thread, GET 200 renders the correct history for a known thread but leaves the previous 404 visible in the upload panel. Reproduced in two browser tabs. The fixed-score policy A check passed.
- **Change Reviewer: 1 High, 5 Medium findings, source-based.** The High is a simulated dispatch committed just before the final graph state is written. After interruption and retry, the initial persisted draft can differ from the one returned by POST and GET. Prior restart tests began after successful POST.
- **Repairs.** Bug Fixer fixed the stale history error and passed 7 focused tests plus type checking. Earth reproduced the dispatch/history mismatch and made PostgreSQL save the exact dispatch outcome with the input fingerprint. The interrupted replay and legacy completed checkpoint tests passed, with 53 backend tests and type checking.
- **Independent repair recheck.** [QA recheck](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/reports/qa-recheck.md) passed five browser checks on the corrected candidate, including 404 to 200 recovery and preserving an independent upload 409. [Change Reviewer recheck](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/reports/change-review-recheck.md) found the original storage High addressed for newly written dispatches under the tested interruption model. The reviewer did not rerun PostgreSQL or the browser.
- **Parallel execution evidence.** The QA browser captured evidence at 11:33:41 and 11:35:13 KST, and Change Reviewer wrote its report at 11:34:57 KST. Both checked the same corrected 62-file candidate and 11-path delta in `/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/recheck`.
- **Historical recheck finding.** The first repair recheck identified another Medium for pre-repair dispatches with a partial checkpoint and no stored terminal outcome. A replay could enter a review hold despite the existing dispatch. The follow-up below addresses this condition separately from the earlier High.

- **Legacy partial-dispatch repair verified.** Both GET and valid replay POST return 409 before analysis for a dispatch with no compatible completed result. Compatible completed results remain available. The implementation suite passed 56 PostgreSQL-backed tests across the backend and type checking. Independent QA reran seven focused PostgreSQL tests with zero failures or skips. It observed zero analysis calls, with the original dispatch row and last checkpoint preserved. The read-only change review found no blocking issue across the four changed paths. [Implementation](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/legacy-dispatch/reports/implementation.md) · [Independent QA](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/legacy-dispatch/reports/qa.md) · [Change review](/Users/kssk3-/OpenBot/Shared/voice-mail-quality-edr8t5ul/legacy-dispatch/reports/change-review.md)
- **Remaining Low.** A historical pre-upgrade replay might have recorded the fingerprint of another WAV if it produced the same dispatch details. The old dispatch row lacks the original fingerprint, so it cannot establish which WAV created it. This is a supported source finding with no runtime reproduction. It remains open with the five earlier Medium findings. The repair stays local and uncommitted.

## Planets workflow for this project

Planets is being used to evaluate role-based parallel work and the coordinator's handoffs. Scope Writer owns assignment, evidence reconciliation, and the channel summary.

1. Assign independent work as soon as its input is available. Mars and Earth can implement in parallel on separate worktrees. Once a candidate and acceptance criteria are usable, QA Tester and Change Reviewer should receive the same identified snapshot as separate tasks with no dependency on one another. A true prerequisite is recorded as a channel dependency.
2. Report actual state from the channel. Assignment acceptance, execution start, and a completed check are separate states. An accepted task with no confirmed start is reported as such and checked before claiming parallel execution.
3. Keep implementation checks as evidence. QA Tester evaluates behavior in the running product, and Change Reviewer inspects the changes. Once a local defect is supported by a reproducible input or a precise trigger, brief Bug Fixer with the affected path, expected behavior, and proof required. Recheck the repair with the applicable verifier and report the combined outcome to the user.
4. Record owner, input, result, and next handoff after each stage. Escalate only decisions that change the agreed acceptance criteria or authorized delivery scope.

## Resume sequence at the earlier checkpoint

1. **Earth — backend owner.** The latest failure diagnosis is complete. Preserve the sanitized evidence. A later authorized change to upstream-error reporting or retry behavior should distinguish provider availability from input or persistence errors. Preserve a review hold for an unresolved recipient and one dispatch per completed thread on replay.
2. **Mars — browser verification owner.** The existing browser checks and policy A result remain applicable; no repeat is scheduled for a documentation-only finding. If the API error contract changes, recheck the error display, the next successful submission, and its same-thread history.
3. **Scope Writer — remaining findings.** Keep the original and comparison WAV outcomes separate when assessing acceptance. The legacy partial-history Medium is closed within its local contract. Prioritize the five original Medium findings and record the historical WAV attribution Low separately. Mars owns frontend contract follow-up, Earth owns backend findings, and Bug Fixer can take a reproduced UI defect. QA Tester reruns affected behavior, and Change Reviewer reinspects affected paths. Full integration and formal project review remain pending. MCP remains deferred.

Approval for a real mail send, deployment, push, or merge is outside this local implementation handoff.
