import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { AiModule, AiService, type AiModuleOptions } from '@nestjs/ai';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { PolicyModule } from '../policy/policy.module.js';
import { AiFactExtractor } from './adapters/ai-fact.extractor.js';
import { HeuristicFactExtractor } from './adapters/heuristic-fact.extractor.js';
import { ConversationsController } from './api/conversations.controller.js';
import { IngestConversation } from './application/ingest-conversation.js';
import { FactExtractor } from './application/ports.js';

/** Registers the extraction model on any OpenAI-compatible endpoint (contract C4). */
export function extractionModels(config: ConfigService<Env, true>): AiModuleOptions {
  const provider = createOpenAICompatible({
    name: 'llm',
    baseURL: config.get('LLM_BASE_URL', { infer: true }),
    apiKey: config.get('LLM_API_KEY', { infer: true }),
    supportsStructuredOutputs: true,
  });
  // Without a key no call is ever made: the heuristic extractor is used instead.
  const model = config.get('LLM_MODEL', { infer: true }) ?? 'unconfigured';
  return { models: { default: provider.chatModel(model) }, defaults: { timeout: '60s' } };
}

/** Bounded context `extraction`: conversation turns into candidate facts, through an LLM port. */
@Module({
  imports: [
    MemoriesModule,
    PolicyModule,
    AiModule.forRootAsync({ inject: [ConfigService], useFactory: extractionModels }),
  ],
  controllers: [ConversationsController],
  providers: [
    IngestConversation,
    {
      provide: FactExtractor,
      inject: [ConfigService, AiService],
      useFactory: (config: ConfigService<Env, true>, ai: AiService): FactExtractor =>
        config.get('LLM_API_KEY', { infer: true }) === undefined
          ? new HeuristicFactExtractor()
          : new AiFactExtractor(ai),
    },
  ],
})
export class ExtractionModule {}
