/** What paid model calls cost, summed per month. Shared by every instance of the service. */
export abstract class SpendLedger {
  /** USD spent in `month` (`YYYY-MM`); 0 when nothing was recorded. */
  abstract spent(month: string): Promise<number>;
  /** Adds `amountUsd` to `month`, atomically with respect to concurrent calls. */
  abstract add(month: string, amountUsd: number): Promise<void>;
}

/** The monthly cap in USD, or `undefined` for none. */
export const MONTHLY_BUDGET_USD = Symbol('MONTHLY_BUDGET_USD');
