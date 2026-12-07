/** The period a monthly budget covers: a calendar month in UTC, as `YYYY-MM`. */
export function monthOf(at: Date): string {
  return at.toISOString().slice(0, 7);
}

/** What is left of a monthly cap once `spentUsd` is spent; never below zero. */
export function remainingBudget(limitUsd: number, spentUsd: number): number {
  return Math.max(0, limitUsd - spentUsd);
}

/** A paid model call was refused because this month's budget is spent. */
export class LlmBudgetSpentError extends Error {
  readonly code = 'llm_budget_spent';

  constructor(readonly month: string) {
    super(`The monthly model budget for ${month} is spent; it resets on the 1st (UTC)`);
    this.name = 'LlmBudgetSpentError';
  }
}
