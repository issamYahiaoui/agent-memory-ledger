import { AiService } from '@nestjs/ai';
import { Logger, Module, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmBudget } from '../budget/application/llm-budget.js';
import { BudgetModule } from '../budget/budget.module.js';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { AiEmbedder } from './adapters/ai.embedder.js';
import { DrizzleHnswIndex } from './adapters/drizzle-hnsw.index.js';
import { DrizzleRecallIndex } from './adapters/drizzle-recall.index.js';
import { HashingEmbedder } from './adapters/hashing.embedder.js';
import { RecallController } from './api/recall.controller.js';
import { AnnIndex, Embedder, RECALL_SETTINGS, RecallIndex } from './application/ports.js';
import { PrepareAnnIndex } from './application/prepare-ann-index.js';
import { Recall } from './application/recall.js';
import { assertValidSettings, type ScoringSettings } from './domain/scoring.js';
import { SqlDatabase } from '../shared/database/sql-database.js';

/** Bounded context `retrieval`: similarity, recency decay and importance, with a breakdown. */
@Module({
  imports: [MemoriesModule, BudgetModule],
  controllers: [RecallController],
  providers: [
    Recall,
    PrepareAnnIndex,
    { provide: AnnIndex, useClass: DrizzleHnswIndex },
    {
      provide: RecallIndex,
      inject: [SqlDatabase, ConfigService],
      useFactory: (database: SqlDatabase, config: ConfigService<Env, true>) =>
        new DrizzleRecallIndex(database, {
          efSearch: config.get('RECALL_HNSW_EF_SEARCH', { infer: true }),
        }),
    },
    {
      provide: Embedder,
      inject: [ConfigService, AiService, LlmBudget],
      useFactory: (config: ConfigService<Env, true>, ai: AiService, budget: LlmBudget) => {
        const model = config.get('EMBEDDING_MODEL', { infer: true });
        return config.get('LLM_API_KEY', { infer: true }) === undefined || model === undefined
          ? new HashingEmbedder()
          : new AiEmbedder(ai, model, budget, config.get('EMBEDDING_DIMENSIONS', { infer: true }));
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
export class RetrievalModule implements OnModuleInit {
  private readonly logger = new Logger(RetrievalModule.name);

  constructor(
    private readonly prepareAnnIndex: PrepareAnnIndex,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Builds the HNSW index for the configured embedder before serving. A failure is logged, not
   * fatal: recall stays correct without the index, only slower on large subjects.
   */
  async onModuleInit(): Promise<void> {
    if (this.config.get('RECALL_VECTOR_INDEX', { infer: true }) === 'none') return;
    try {
      const { model, outcome } = await this.prepareAnnIndex.execute();
      this.logger.log(`HNSW index for ${model}: ${outcome}`);
    } catch (error) {
      this.logger.warn(`HNSW index not prepared, recall scans exactly: ${String(error)}`);
    }
  }
}
