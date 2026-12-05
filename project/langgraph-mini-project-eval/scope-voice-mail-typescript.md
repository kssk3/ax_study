# Scope: Voice-to-business-email agent in TypeScript

Version 1 — 2026-12-04 — Status: Draft — waiting for approval

**Problem** — The learner needs to turn a recorded memo into a business email, including the recipient, request, and due date. The assignment makes transcription, address-book matching, and draft review parts of one workflow, and the channel request calls for separate backend, frontend, and MCP modules. [Assignment §1–2](PROJECT.md#1-프로젝트-개요)

## In

1. A TypeScript LangGraph workflow that accepts audio directly, extracts a transcript and email fields, and resolves or updates the recipient in the address book.
2. A Critic score and feedback, up to two draft revisions, and a simulated send outcome or a clear reason for stopping.
3. The two specified REST routes, with PostgreSQL history and a final snapshot by `thread_id` available after backend restart.
4. A browser page for audio upload and inspection of the final draft, review outcome, and execution history.
5. A local MCP server in its own module that can look up the result of an existing run.
6. Evaluation cases with expected outcomes and evidence for the graph, persistent REST contract, and both consumers.

## Out

- Delivery through SMTP, Gmail, or a real mail provider. The assignment specifies console logging and a simulated completion status. [Assignment §4, Step 2](PROJECT.md#step-2-에이전트-노드-구현)
- AWS deployment, separately deployed domain services, and production authentication. The first milestone is a local learning project.
- MCP-triggered workflow execution and a new review queue. A run that requires review exposes its reason and draft in the existing result and history.

## Done when

1. **Workflow** — A consented or synthetic recording yields the expected recipient, request, and due date in a live audio check. Deterministic graph cases also verify contact matches and updates, immediate pass, pass after revision, exhaustion after two revisions, and an unresolved recipient.
2. **Persistence and API** — Both specified routes match the approved contract. After restarting the backend against the same PostgreSQL data, GET returns the same terminal outcome, draft, and contact change for the test thread. A repeated request creates no second simulated-send record.
3. **Module boundaries** — The frontend and MCP Inspector show the expected result from the same backend run. An import-boundary check confirms zero external runtime package imports in domain/application and zero imports of another module's internals by frontend or MCP.

**First deliverable** — One backend-only LangGraph run with fixed extracted fields, an in-memory address book, a fixed passing score, and a fake sender. Date to agree. It proves that the graph can resolve a recipient and produce one inspectable outcome through injected port implementations. Step 3 checks native-audio compatibility independently.

**Owners and timing** — Backend, frontend, MCP, and evaluation implementers are unassigned. The requester approves scope and assignment deviations. Delivery date and capacity are to agree.

## Decisions needed before the affected step

| Decision | Options and proposal | Decides | Blocks |
| --- | --- | --- | --- |
| Score stays below 4 after two revisions | A. Follow Step 3 literally and simulate sending on attempt exhaustion. B. Return `needs_review` with the draft and feedback. **Propose B** because it preserves the quality gate in the overview. Record it as a spec deviation if approved. | Requester | Exhaustion branch, API status mapping, and acceptance fixture |
| Audio model and grading constraint | The stack lists OpenAI audio-in, while Step 2 names Gemini 3.5 Flash. Confirm the exact required ID if graded, or approve **`gemini-3.5-flash-lite` as the first candidate**. Google lists native audio and structured output for that ID. Confirm account access and one structured response before binding it. [Model card](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) | Requester | Live model adapter and acceptance sample |
| Audio input at the REST boundary | A. **Propose browser multipart upload** with `thread_id`. B. If the assignment evaluator calls the path-based contract, accept a path relative to an allowlisted fixture directory as a compatibility input. Both map to the same application input. | Requester | Final POST schema and frontend submission |
| Missing or ambiguous recipient | A. Apply an agreed, configured organizational address rule. B. **Propose `needs_review`** for absent, conflicting, or ambiguous addresses. Register a new contact from an explicitly dictated, valid, unambiguous email. | Requester | Contact synchronization and unresolved-recipient cases |

## Risks

| Trigger | Response |
| --- | --- |
| An audio call returns an unavailable-model error or misses a required field | Keep the fixture suite running. At the live-model gate, confirm the configured ID, audio format, and schema result with one test recording. Treat absent recipient or due date as an explicit outcome. |
| A spoken address conflicts with an existing contact, or a name maps to multiple contacts | Preserve the existing record and apply the approved resolution rule. Keep a fixture for this case. |
| A repeated or concurrent call creates a second contact or simulated-send record | Use an atomic contact upsert and a unique simulated-send record per thread. Reject overlapping work for one thread and cover the retry case. |
| The API reports success but history disappears after restart | Verify checkpointer initialization and query the same thread using a restarted backend process and the same PostgreSQL database. |

---

## Implementation plan for review

### Modules and dependency direction

**Proposed layout** — One repository with npm workspaces `backend/`, `frontend/`, and `mcp/`. Each has its own package, entry point, and local checks. Fastify and Next.js are proposed TypeScript equivalents for FastAPI and Jinja2. The MCP transport starts with local `stdio`. This layout keeps one owner for the workflow and its data while allowing each consumer to be exercised separately. [Fastify docs](https://fastify.dev/docs/latest/) · [Next.js TypeScript](https://nextjs.org/docs/app/api-reference/config/typescript) · [MCP TypeScript server guide](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-server.md)

| Unit | Owns | Calls |
| --- | --- | --- |
| `backend/domain` | One voice-mail domain. `VoiceMailRun` owns permitted lifecycle transitions and revision count. `EmailAddress` and `QualityScore` enforce their valid ranges or formats. A quality policy maps score and revision count to the next action. | Domain objects and TypeScript primitives |
| `backend/application` | `ProcessVoiceMail` and `GetVoiceMailHistory` use cases. Owns the interfaces for workflow execution and history, audio extraction, contact repository, draft review and revision, and simulated dispatch at their external boundaries. | Domain and application-owned interfaces |
| `backend/adapters/inbound` and `backend/adapters/outbound` | Fastify input validation and response mapping. LangGraph nodes adapt application operations and follow the domain's routing decision. Gemini, PostgreSQL, and the simulated sender implement application interfaces. | Application interfaces and provider libraries |
| Backend startup | Creates concrete adapters and injects them via constructors. Owns resource initialization and shutdown. | Adapter implementations |
| `frontend` | File input, pending/error state, draft, review feedback, and thread history. | Published backend HTTP contract |
| `mcp` | `get_voice_mail_history(thread_id)` and mapping of backend results and errors to MCP responses. | Published backend HTTP contract |

Keep graph state as serializable data, then map it to domain objects at the node boundary. This lets a restored snapshot use the same rules as a new run. For example, the Critic adapter supplies a score while the domain decides whether a score of 3 permits another revision. Inject the adapter so both branches can be checked with fixed scores. The dependency direction is `adapters → application → domain`, with framework and database objects wired only at startup or held inside adapters.

### Workflow and contract

- `process_audio → sync_contacts → critique_draft`. Extract a transcript, recipient name or explicitly spoken address, request, due date, subject, and body. Track missing fields explicitly. Keep the original request and date through each rewrite.
- First review starts at revision count 0. Critic records a 1–5 score and feedback for tone, clarity, and deadline. A valid recipient and score of 4–5 lead to `send_email`. A lower score with count below two leads to `refine_draft`, increments the count, and loops. The exhaustion outcome follows the approved option above. An unresolved recipient stops before simulated dispatch. [Assignment §4](PROJECT.md#4-단계별-구현) · [LangGraph branches and loops](https://docs.langchain.com/oss/javascript/langgraph/graph-api-control-flow)
- `send_email` records one simulated dispatch and logs its outcome. The durable record is the acceptance evidence. Store the address book separately from graph snapshots, and attach the contact change for that run to its history. Initialize the TypeScript `PostgresSaver` before serving and query history using LangGraph's `thread_id`. [LangGraph checkpointers](https://docs.langchain.com/oss/javascript/langgraph/checkpointers) · [PostgresSaver reference](https://reference.langchain.com/javascript/langchain-langgraph-checkpoint-postgres/index/PostgresSaver)
- `POST /v1/voice-mail/process` takes `thread_id` and the approved audio input, awaits the run, and returns its terminal result. `GET /v1/voice-mail/{thread_id}/history` returns ordered steps and the final snapshot. A terminal result includes the thread ID, result status and reason, recipient, subject, body, due date, score, feedback, revision count, and contact change when present.
- **Proposed API semantics** — One audio request per thread. Reuse the stored result for an exact completed retry. A different input or an overlapping POST for that thread returns a conflict. Return an explicit unknown-thread error on GET. A valid run stopping for review is a business outcome. Invalid audio and provider/storage failures use separate error responses. Frontend and MCP preserve these distinctions.

### Sequence and evidence

| Step | Smallest result | Proposed check |
| --- | --- | --- |
| 1. Backend slice | Fixed audio-analysis output through the real graph to a fake sender | Known test contact resolves, score 4 passes, revision count stays at 0, and the fake sender records one call. |
| 2. Domain and loop | Graph branches and contact rules expressed as tests before their implementation | Score sequences `[4]`, `[3,4]`, and `[3,3,3]` yield 0, 1, and 2 revisions. Assert the approved exhaustion result. Exercise a new explicit address, ambiguous contact, and repeated contact update. |
| 3. Live audio adapter | Native audio produces validated fields through the same port | A short labeled recording yields the expected recipient, request, and due date. Compare those fields to manually specified expectations. Keep live evidence distinct from fixture results. |
| 4. PostgreSQL and REST | Both routes expose persisted results | Capture POST and GET evidence, restart the API, repeat GET, and compare the same outcome and contact change. Check invalid audio, an unknown thread, and repeated POST. |
| 5. Frontend and MCP | Browser upload and MCP lookup using the public contract | Upload a sample in the web UI. Query its thread through MCP Inspector and compare status, score, and revisions to the same GET result. Run the import-boundary check. |

**Assumptions** — A local demonstration and a single recipient per run are sufficient for the first scope. Module names, framework choices, REST input and errors, and the read-only MCP tool are draft design proposals. Use artificial example addresses for acceptance evidence.

**Review focus** — Confirm how the evaluator grades the two-revision cutoff and file-path input. Confirm whether the exact model ID is mandatory before treating a documented alternative as acceptable.
