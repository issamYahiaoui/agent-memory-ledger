import { AiService } from '@nestjs/ai';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmBudget } from '../budget/application/llm-budget.js';
import { BudgetModule } from '../budget/budget.module.js';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { PolicyModule } from '../policy/policy.module.js';
import { AiFactExtractor } from './adapters/ai-fact.extractor.js';
import { HeuristicFactExtractor } from './adapters/heuristic-fact.extractor.js';
import { ConversationsController } from './api/conversations.controller.js';
import { IngestConversation } from './application/ingest-conversation.js';
import { FactExtractor } from './application/ports.js';

/** Bounded context `extraction`: conversation turns into candidate facts, through an LLM port. */
@Module({
  imports: [MemoriesModule, PolicyModule, BudgetModule],
  controllers: [ConversationsController],
  providers: [
    IngestConversation,
    {
      provide: FactExtractor,
      inject: [ConfigService, AiService, LlmBudget],
      useFactory: (config: ConfigService<Env, true>, ai: AiService, budget: LlmBudget) =>
        config.get('LLM_API_KEY', { infer: true }) === undefined
          ? new HeuristicFactExtractor()
          : new AiFactExtractor(ai, { budget, fallback: new HeuristicFactExtractor() }),
    },
  ],
})
export class ExtractionModule {}
