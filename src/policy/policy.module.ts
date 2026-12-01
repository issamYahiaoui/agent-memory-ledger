import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { DrizzleDecisionLedger } from './adapters/drizzle-decision.ledger.js';
import { LexicalFactComparator } from './adapters/lexical-fact.comparator.js';
import { DecisionsController } from './api/decisions.controller.js';
import { ApplyPolicy, ListDecisions } from './application/apply-policy.js';
import { DecisionLedger, FactComparator, POLICY_SETTINGS } from './application/ports.js';
import { RememberFact } from './application/remember-fact.js';
import type { PolicySettings } from './domain/policy.js';

/** Bounded context `policy`: decides add, update, merge, reject or contradiction, and records why. */
@Module({
  imports: [MemoriesModule],
  controllers: [DecisionsController],
  providers: [
    ApplyPolicy,
    ListDecisions,
    RememberFact,
    { provide: FactComparator, useFactory: () => new LexicalFactComparator() },
    { provide: DecisionLedger, useClass: DrizzleDecisionLedger },
    {
      provide: POLICY_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PolicySettings => ({
        minImportance: config.get('POLICY_MIN_IMPORTANCE', { infer: true }),
      }),
    },
  ],
  exports: [ApplyPolicy, RememberFact, ListDecisions],
})
export class PolicyModule {}
