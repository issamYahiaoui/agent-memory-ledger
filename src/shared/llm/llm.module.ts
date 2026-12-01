import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { AiModule, type AiModuleOptions } from '@nestjs/ai';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import { recordEmbeddingUsage, recordLlmUsage } from '../../telemetry/metrics.js';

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
  const input = config.get('LLM_PRICE_INPUT', { infer: true });
  const output = config.get('LLM_PRICE_OUTPUT', { infer: true });
  const embeddingInput = config.get('EMBEDDING_PRICE_INPUT', { infer: true });
  return {
    models: {
      default: {
        model: provider.chatModel(chat),
        ...(input === undefined || output === undefined ? {} : { pricing: { input, output } }),
      },
    },
    embeddingModels: {
      default: {
        model: provider.embeddingModel(embedding),
        ...(embeddingInput === undefined ? {} : { pricing: { input: embeddingInput } }),
      },
    },
    defaults: { timeout: '60s' },
    onUsage: recordLlmUsage,
    onEmbeddingUsage: recordEmbeddingUsage,
  };
}

/** `@nestjs/ai`, registered once for every bounded context that needs a model. */
@Module({
  imports: [
    AiModule.forRootAsync({ isGlobal: true, inject: [ConfigService], useFactory: llmModels }),
  ],
})
export class LlmModule {}
