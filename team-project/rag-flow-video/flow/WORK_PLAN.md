# RAG demonstration plan

## Three-case presentation

[Combined presentation with three chapters](videos/flow-three-cases.mp4)

| Chapter start | Case and source | What viewers can follow |
| --- | --- | --- |
| 00:00.0 | Paper carton, recorded live | Search and answer, handoff to the right panel, then an assumed trace arrival. |
| 00:28.5 | Television, stored run `04c94b4ec2974bd28a22646dfdc4b0c3` | Two colloquial expressions are rewritten. Of five retrieved candidates, the fifth is cited. The reconstructed landing shows `answered`. |
| 00:51.8 | Nuclear waste, stored run `7365df40b89e48969b2c10ccfaf8a2d3` | Five candidates are retrieved. The top score is 0.405, but the answer has no citations and returns `insufficient_evidence`. The reconstructed landing shows that outcome. |

The paper-carton chapter preserves the previous presentation cut. The second and third chapters use the existing verification-run animations. Those verification runs disabled external tracing. In each of the two added chapters, the last six seconds illustrate the question chip moving to a hypothetical Langfuse row. The row uses the respective run's original start time in Seoul. Remote latency is left blank with a dash. The combined video is 2,158 frames at 30 fps (71.93 seconds).

## Paper-carton source cut

The presentation follows a paper-carton question in Seodaemun-gu from submission to a row in the Langfuse table. The final scene uses the requested assumption that the trace eventually arrived after the recording window.

[Presentation cut](videos/flow-live-paper-carton-landing.mp4) · [Original capture](videos/flow-live-paper-carton.mp4) · [Earlier edit showing the timeout](videos/flow-live-paper-carton-edited.mp4)

## Edit decisions

| Video time | Scene | Source |
| --- | --- | --- |
| 00:00–00:22 | Show the question, search candidates, answer, citation and the trace chip crossing into the right panel. | Captured footage with Korean captions. The opening identifies the answer still visible from the previous question. |
| 00:22–00:28.5 | Skip the ingestion delay, insert a row, move the chip onto it and highlight the row. Hold the settled view long enough to read it. | Offline reconstruction. A Korean label identifies the assumption throughout this segment. |

## Reconstruction details

The new row uses the local run's start time, 2026-11-26 23:22:20 KST, in the table’s Start Time column. Its observation name is `rag-pipeline` and its trace name is `RAG A`, consistent with the team runtime. The latency field shows a dash because remote latency was unavailable. The chip shrinks into the row over approximately 0.9 seconds, following the landing motion in `right.js`. The right-panel indicator then advances to step four.

## Evidence and acceptance

- Run ID: `436c250093044509a16dedc54b8497e4`. Derived trace ID: `aa10b75b682e23b0b86c7df711ef1511`.
- The local run returned `answered` with five candidates and one citation. The capture recorded the handoff about 17 seconds after submission.
- During the original capture the row was not observed within the panel's 60-second wait. A subsequent read at 23:28 KST timed out. The reconstructed sequence makes no claim about actual arrival time.
- Delivery checks: confirm that the capture-to-reconstruction cut retains both panels, the assumption label is visible at the cut, the chip lands in the new row, and the final row remains readable. Decode the full MP4 and check its frame count, duration and dimensions.
