import { AiService } from '@nestjs/ai';
import { Embedder } from '../application/ports.js';

/**
 * Embeddings from the model registered as `default` in `@nestjs/ai`'s `embeddingModels`, on any
 * OpenAI-compatible endpoint (contract C4). `model` names the vector space stored with each memory.
 */
export class AiEmbedder extends Embedder {
  constructor(
    private readonly ai: AiService,
    readonly model: string,
  ) {
    super();
  }

  async embed(texts: readonly string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const { embeddings } = await this.ai.embedMany({ values: [...texts], label: 'recall' });
    return embeddings;
  }
}
