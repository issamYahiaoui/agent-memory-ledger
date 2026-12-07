import { AiService } from '@nestjs/ai';
import type { LlmBudget } from '../../budget/application/llm-budget.js';
import { Embedder } from '../application/ports.js';

/**
 * Embeddings from the model registered as `default` in `@nestjs/ai`'s `embeddingModels`, on any
 * OpenAI-compatible endpoint (contract C4). `model` names the vector space stored with each memory.
 * With a budget, no call is made once the month's budget is spent (`LlmBudgetSpentError`): falling
 * back to another embedder would mix vector spaces.
 */
export class AiEmbedder extends Embedder {
  constructor(
    private readonly ai: AiService,
    readonly model: string,
    private readonly budget?: LlmBudget,
  ) {
    super();
  }

  async embed(texts: readonly string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    await this.budget?.assertAvailable();
    const { embeddings } = await this.ai.embedMany({ values: [...texts], label: 'recall' });
    return embeddings;
  }
}
