import { DomainError } from "./DomainError.js";

/** Value object: a Critic score on the 1–5 business-email scale. */
export class QualityScore {
  static readonly MIN = 1;
  static readonly MAX = 5;
  static readonly PASSING = 4;

  private constructor(readonly value: number) {}

  static of(value: number): QualityScore {
    if (!Number.isInteger(value) || value < QualityScore.MIN || value > QualityScore.MAX) {
      throw new DomainError(`Quality score must be an integer 1–5, got ${value}`);
    }
    return new QualityScore(value);
  }

  passes(): boolean {
    return this.value >= QualityScore.PASSING;
  }
}
