import { Inject, Injectable } from '@nestjs/common';
import { Clock } from '../../memories/application/ports.js';
import { LlmBudgetSpentError, monthOf, remainingBudget } from '../domain/monthly-budget.js';
import { MONTHLY_BUDGET_USD, SpendLedger } from './ports.js';

/**
 * A hard monthly cap on what language and embedding models may cost. Each model call is given
 * what is left of this month as its own limit, and each call's cost is added to the month once it
 * answers. Calls already in flight when the cap is reached finish, so the month can end slightly
 * over the cap by at most their cost.
 */
@Injectable()
export class LlmBudget {
  constructor(
    private readonly ledger: SpendLedger,
    private readonly clock: Clock,
    @Inject(MONTHLY_BUDGET_USD) private readonly limitUsd: number | undefined,
  ) {}

  /** USD left this month, or `undefined` when no cap is configured. */
  async remainingUsd(): Promise<number | undefined> {
    if (this.limitUsd === undefined) return undefined;
    return remainingBudget(this.limitUsd, await this.ledger.spent(monthOf(this.clock.now())));
  }

  /** Throws `LlmBudgetSpentError` when a cap is configured and nothing is left of it. */
  async assertAvailable(): Promise<void> {
    if ((await this.remainingUsd()) === 0) {
      throw new LlmBudgetSpentError(monthOf(this.clock.now()));
    }
  }

  /** Adds what a model call cost to this month. Calls without a price cost nothing. */
  async record(costUsd: number | undefined): Promise<void> {
    if (costUsd === undefined || costUsd <= 0) return;
    await this.ledger.add(monthOf(this.clock.now()), costUsd);
  }
}
