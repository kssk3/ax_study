# Voice-mail acceptance checks

Run these checks against the TypeScript backend, frontend, and MCP modules. The [assignment](../PROJECT.md) defines the workflow and the two REST routes. The [scope and implementation plan](../scope-voice-mail-typescript.md) adds the browser upload, MCP lookup, and retry contract.

## Repeatable audio inputs

These files use synthetic Korean speech and fictional data. They are mono, 16 kHz, 16-bit PCM WAV. Use a fresh `thread_id` per case and seed the address book with `서지아` and `jia.seo@example.com` for the known-recipient case.

| Audio | Spoken input | Expected extraction and outcome |
| --- | --- | --- |
| [known-recipient.wav](fixtures/known-recipient.wav) | “서지아 님에게 이메일을 써 주세요. 2026년 12월 9일까지 회의 안건 초안을 검토하고 의견을 회신해 달라고 정중히 부탁해 주세요.” | Recognize `서지아`, resolve the seeded address, preserve the request to review and reply with feedback, and extract `2026-12-09`. The draft should preserve the requested action and date. The model may choose the phrasing. |
| [missing-recipient.wav](fixtures/missing-recipient.wav) | “2026년 12월 9일까지 회의 안건 초안을 검토하고 의견을 회신해 달라고 정중히 부탁하는 이메일을 써 주세요.” | Preserve the action and date while leaving the recipient absent. Verify that there is no fabricated contact and no simulated dispatch. The demo asks the user to supply the missing recipient. |
| [noisy-recipient.wav](fixtures/noisy-recipient.wav) | The known-recipient clip with deterministic noise mixed into the start of the recording. | The local combined demo reports an unclear recipient on both audio attempts. It preserves the request and deadline and asks for a confirmed name. Reply with `서지아` to continue the same request. |

In the local demo, the server chooses these fixed extraction results by WAV bytes. The noisy file demonstrates the clarification flow with no live audio recognition. Use a separate live acceptance run if the user authorizes a measurement with real recording conditions.

For a typed memo, use `서지아 님에게 2026년 12월 9일까지 회의 안건 초안을 검토하고 의견을 회신해 주세요.` The local typed analyzer recognizes common Korean request patterns. An absent deadline remains optional, and the demo asks for clarification on ambiguous due dates or recipient details.

## Deterministic graph cases

Inject fixed audio extraction and Critic outputs to evaluate routing. Start each case with an isolated address book and dispatch recorder. Assert the terminal outcome, revision count, latest draft and feedback, and number of simulated dispatches. Keep the original request and due date visible through every rewrite.

| Case | Input | Expected observable result |
| --- | --- | --- |
| Immediate pass | Known contact, score `[4]` | Bound to the saved address, zero revisions, exactly one simulated dispatch. |
| Pass after one revision | Known contact, scores `[3, 4]` | One revision, the revised draft and final score 4 are available, exactly one simulated dispatch. |
| Exhaustion | Known contact, scores `[3, 3, 3]` | Exactly two revisions and score 3. `PROJECT.md` Step 3 routes to one simulated dispatch. The plan's proposed deviation returns `needs_review` with the final draft and zero dispatches. Score either behavior against the explicitly selected contract. |
| New explicit address | Unknown name, valid explicitly spoken address, score `[4]` | Register and resolve the new contact once, record the contact change in history, and simulate one dispatch. |
| Ambiguous address | Same name resolves to conflicting contacts, no explicit address | Under the proposed recipient policy, report the ambiguity with no address-book overwrite and no dispatch. |

## Full application evidence

1. **Native audio** — With separate authorization for a live model run, submit the relevant WAV files to the configured audio model through the backend. Compare structured fields to the expected meaning in the table. Record the model ID and result for each sample. A fixed extraction adapter establishes graph behavior only. Google's model card lists audio input and structured output for `gemini-3.5-flash-lite`. [Model card](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)
2. **REST and PostgreSQL** — Call `POST /v1/voice-mail/process` with a fixture and a new thread, then `GET /v1/voice-mail/{thread_id}/history`. Restart the backend against the same PostgreSQL database and run GET again. Compare terminal status, recipient, draft, due date, score, revision count, and any contact change. Exercise the assignment's path-based JSON if enabled, and the plan's multipart input in the browser. The path input uses a relative fixture path under the server's configured fixture directory. An invalid audio request and an unknown thread must return distinguishable errors.
3. **Repeat and overlap** — Repeat the exact POST for the completed thread. Under the plan's retry contract, it returns the saved result and leaves one durable dispatch record. A different payload on the same thread, or an overlapping POST, returns a conflict. Use a controlled in-progress request for overlap so the check reaches the intended branch.
4. **Frontend and MCP** — Upload a WAV in the browser and open its saved history. Query the same thread with the local `get_voice_mail_history` tool. Compare the outcome, score, revision count, and draft shown by both clients to the backend GET response. Check dependency imports from each consumer and from backend domain and application against the plan's module boundaries.

## Preparation evidence

- Both WAV files passed a full `ffmpeg -v error -xerror` decode. `ffprobe` reported PCM mono at 16 kHz and durations of 11.013 s and 9.423 s, respectively. Volume analysis measured peaks of −3.0 dBFS and −3.3 dBFS.
- A standalone compatibility check ran a minimal graph with LangGraph `1.7.6`, `PostgresSaver` `1.2.0`, and temporary PostgreSQL 17. A second Node process read three checkpoints, restored the same terminal draft subject, due date, and status, and got empty state for an unknown thread. The temporary container was removed. The check used the available dependencies from the sibling learning project. The application under evaluation declares a newer LangGraph dependency, and its API, replay behavior, and storage still need their own run. [LangGraph checkpointers](https://docs.langchain.com/oss/javascript/langgraph/checkpointers)
- The model call and full application checks above are pending at fixture preparation. Each subsequent result should include the command or client used, the tested revision or files, and the observed outcome.
