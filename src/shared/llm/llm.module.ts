import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { AiModule, type AiModuleOptions } from '@nestjs/ai';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';

/**
 * Registers the language and embedding models on any OpenAI-compatible endpoint (contract C4).
 * Without `LLM_API_KEY` no call is ever made: the heuristic extractor and the hashing embedder
 * are used instead, so the names below are placeholders.
 */
export function llmModels(config: ConfigService<Env, true>): AiModuleOptions {
  const provider = createOpenAICompatible({
    name: 'llm',
    baseURL: config.get('LLM_BASE_URL', { infer: true }),
    apiKey: config.get('LLM_API_KEY', { infer: true }),
    supportsStructuredOutputs: true,
  });
  const chat = config.get('LLM_MODEL', { infer: true }) ?? 'unconfigured';
  const embedding = config.get('EMBEDDING_MODEL', { infer: true }) ?? 'unconfigured';
  return {
    models: { default: provider.chatModel(chat) },
    embeddingModels: { default: provider.embeddingModel(embedding) },
    defaults: { timeout: '60s' },
  };
}

/** `@nestjs/ai`, registered once for every bounded context that needs a model. */
@Module({
  imports: [
    AiModule.forRootAsync({ isGlobal: true, inject: [ConfigService], useFactory: llmModels }),
  ],
})
export class LlmModule {}
