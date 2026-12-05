import type { QualityScore } from "./QualityScore.js";

export type ReviewDecision = "send" | "refine" | "needs_review";

/**
 * Domain policy for the Critic loop.
 *
 * For a resolved recipient, PROJECT.md Step 3 permits simulated dispatch at
 * a passing score or once the two permitted revisions have been used.
 */
export class QualityPolicy {
  static readonly MAX_REVISIONS = 2;

  constructor(private readonly sendOnExhaustion = true) {}

  decide(score: QualityScore, revisionCount: number): ReviewDecision {
    if (score.passes()) return "send";
    if (revisionCount < QualityPolicy.MAX_REVISIONS) return "refine";
    return this.sendOnExhaustion ? "send" : "needs_review";
  }
}
