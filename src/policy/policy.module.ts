import { AiService } from '@nestjs/ai';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmBudget } from '../budget/application/llm-budget.js';
import { BudgetModule } from '../budget/budget.module.js';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { DrizzleDecisionLedger } from './adapters/drizzle-decision.ledger.js';
import { Embedder } from '../retrieval/application/ports.js';
import { RetrievalModule } from '../retrieval/retrieval.module.js';
import {
  DEFAULT_EMBEDDING_THRESHOLDS,
  EmbeddingFactComparator,
} from './adapters/embedding-fact.comparator.js';
import { AiFactMerger } from './adapters/ai-fact.merger.js';
import { JoinFactMerger } from './adapters/join-fact.merger.js';
import { LexicalFactComparator } from './adapters/lexical-fact.comparator.js';
import { DecisionsController } from './api/decisions.controller.js';
import { ApplyPolicy, ListDecisions } from './application/apply-policy.js';
import {
  DecisionLedger,
  FactComparator,
  FactMerger,
  POLICY_SETTINGS,
} from './application/ports.js';
import { RememberFact } from './application/remember-fact.js';
import type { PolicySettings } from './domain/policy.js';

/** Bounded context `policy`: decides add, update, merge, reject or contradiction, and records why. */
@Module({
  imports: [MemoriesModule, RetrievalModule, BudgetModule],
  controllers: [DecisionsController],
  providers: [
    ApplyPolicy,
    ListDecisions,
    RememberFact,
    {
      provide: FactComparator,
      inject: [ConfigService, Embedder],
      useFactory: (config: ConfigService<Env, true>, embedder: Embedder): FactComparator =>
        config.get('POLICY_COMPARATOR', { infer: true }) === 'embedding'
          ? new EmbeddingFactComparator(embedder, {
              ...DEFAULT_EMBEDDING_THRESHOLDS,
              related: config.get('POLICY_RELATED_SIMILARITY', { infer: true }),
              duplicate: config.get('POLICY_DUPLICATE_SIMILARITY', { infer: true }),
            })
          : new LexicalFactComparator(),
    },
    {
      provide: FactMerger,
      inject: [ConfigService, AiService, LlmBudget],
      useFactory: (
        config: ConfigService<Env, true>,
        ai: AiService,
        budget: LlmBudget,
      ): FactMerger =>
        config.get('POLICY_MERGER', { infer: true }) === 'llm'
          ? new AiFactMerger(ai, { budget, fallback: new JoinFactMerger() })
          : new JoinFactMerger(),
    },
    { provide: DecisionLedger, useClass: DrizzleDecisionLedger },
    {
      provide: POLICY_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PolicySettings => ({
        minImportance: config.get('POLICY_MIN_IMPORTANCE', { infer: true }),
      }),
    },
  ],
  exports: [ApplyPolicy, RememberFact, ListDecisions, FactMerger],
})
export class PolicyModule {}
