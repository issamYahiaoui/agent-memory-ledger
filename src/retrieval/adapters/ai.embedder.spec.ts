import type { AiService } from '@nestjs/ai';
import { AiEmbedder } from './ai.embedder.js';

describe('AiEmbedder', () => {
  it('embeds through AiService.embedMany and keeps input order', async () => {
    const embedMany = vi.fn((options: { values: string[] }) =>
      Promise.resolve({ embeddings: options.values.map((v) => [v.length, 1]) }),
    );
    const embedder = new AiEmbedder(
      { embedMany } as unknown as AiService,
      'text-embedding-3-small',
    );
    expect(await embedder.embed(['ab', 'abc'])).toEqual([
      [2, 1],
      [3, 1],
    ]);
    expect(embedMany).toHaveBeenCalledWith({ values: ['ab', 'abc'], label: 'recall' });
    expect(embedder.model).toBe('text-embedding-3-small');
  });

  it('makes no call for an empty batch', async () => {
    const embedMany = vi.fn();
    const embedder = new AiEmbedder({ embedMany } as unknown as AiService, 'm');
    expect(await embedder.embed([])).toEqual([]);
    expect(embedMany).not.toHaveBeenCalled();
  });
});
