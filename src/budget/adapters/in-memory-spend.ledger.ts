import { Injectable } from '@nestjs/common';
import { SpendLedger } from '../application/ports.js';

/** Spend in process memory, for unit tests. */
@Injectable()
export class InMemorySpendLedger extends SpendLedger {
  private readonly months = new Map<string, number>();

  spent(month: string): Promise<number> {
    return Promise.resolve(this.months.get(month) ?? 0);
  }

  add(month: string, amountUsd: number): Promise<void> {
    this.months.set(month, (this.months.get(month) ?? 0) + amountUsd);
    return Promise.resolve();
  }
}
