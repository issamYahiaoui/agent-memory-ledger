import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { DrizzleSpendLedger } from './adapters/drizzle-spend.ledger.js';
import { BudgetErrorFilter } from './api/budget-error.filter.js';
import { LlmBudget } from './application/llm-budget.js';
import { MONTHLY_BUDGET_USD, SpendLedger } from './application/ports.js';

/** Bounded context `budget`: a hard monthly cap on what paid model calls may cost. */
@Module({
  imports: [MemoriesModule],
  providers: [
    LlmBudget,
    { provide: SpendLedger, useClass: DrizzleSpendLedger },
    {
      provide: MONTHLY_BUDGET_USD,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): number | undefined => {
        const limitUsd: number | undefined = config.get('LLM_MONTHLY_BUDGET_USD', { infer: true });
        return limitUsd;
      },
    },
    { provide: APP_FILTER, useClass: BudgetErrorFilter },
  ],
  exports: [LlmBudget],
})
export class BudgetModule {}
