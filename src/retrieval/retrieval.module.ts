import { AiService } from '@nestjs/ai';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmBudget } from '../budget/application/llm-budget.js';
import { BudgetModule } from '../budget/budget.module.js';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { AiEmbedder } from './adapters/ai.embedder.js';
import { DrizzleRecallIndex } from './adapters/drizzle-recall.index.js';
import { HashingEmbedder } from './adapters/hashing.embedder.js';
import { RecallController } from './api/recall.controller.js';
import { Embedder, RECALL_SETTINGS, RecallIndex } from './application/ports.js';
import { Recall } from './application/recall.js';
import { assertValidSettings, type ScoringSettings } from './domain/scoring.js';

/** Bounded context `retrieval`: similarity, recency decay and importance, with a breakdown. */
@Module({
  imports: [MemoriesModule, BudgetModule],
  controllers: [RecallController],
  providers: [
    Recall,
    { provide: RecallIndex, useClass: DrizzleRecallIndex },
    {
      provide: Embedder,
      inject: [ConfigService, AiService, LlmBudget],
      useFactory: (config: ConfigService<Env, true>, ai: AiService, budget: LlmBudget) => {
        const model = config.get('EMBEDDING_MODEL', { infer: true });
        return config.get('LLM_API_KEY', { infer: true }) === undefined || model === undefined
          ? new HashingEmbedder()
          : new AiEmbedder(ai, model, budget);
      },
    },
    {
      provide: RECALL_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): ScoringSettings => {
        const settings = {
          weights: {
            similarity: config.get('RECALL_WEIGHT_SIMILARITY', { infer: true }),
            recency: config.get('RECALL_WEIGHT_RECENCY', { infer: true }),
            importance: config.get('RECALL_WEIGHT_IMPORTANCE', { infer: true }),
          },
          halfLifeDays: config.get('RECALL_HALF_LIFE_DAYS', { infer: true }),
        };
        assertValidSettings(settings);
        return settings;
      },
    },
  ],
  exports: [Recall, Embedder],
})
export class RetrievalModule {}
