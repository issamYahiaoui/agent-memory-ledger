import { Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { SqlDatabase } from '../../shared/database/sql-database.js';
import { llmSpend } from '../../shared/database/schema.js';
import { SpendLedger } from '../application/ports.js';

/** Spend per month in Postgres, so every instance and every restart sees the same total. */
@Injectable()
export class DrizzleSpendLedger extends SpendLedger {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  async spent(month: string): Promise<number> {
    const [row] = await this.database.db
      .select({ costUsd: llmSpend.costUsd })
      .from(llmSpend)
      .where(eq(llmSpend.month, month));
    return row?.costUsd ?? 0;
  }

  async add(month: string, amountUsd: number): Promise<void> {
    await this.database.db
      .insert(llmSpend)
      .values({ month, costUsd: amountUsd })
      .onConflictDoUpdate({
        target: llmSpend.month,
        set: { costUsd: sql`${llmSpend.costUsd} + excluded.cost_usd` },
      });
  }
}
