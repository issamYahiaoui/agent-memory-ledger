import { cosine } from '../domain/scoring.js';
import { contentWords, HashingEmbedder } from './hashing.embedder.js';

describe('HashingEmbedder', () => {
  const embedder = new HashingEmbedder();
  const sim = async (a: string, b: string) => {
    const [va, vb] = await embedder.embed([a, b]);
    return cosine(va ?? [], vb ?? []);
  };

  it('returns unit vectors of the configured size, the same every time', async () => {
    const [v1] = await embedder.embed(['Prefers green tea']);
    const [v2] = await embedder.embed(['Prefers green tea']);
    expect(v1).toHaveLength(256);
    expect(v1).toEqual(v2);
    expect(Math.hypot(...(v1 ?? []))).toBeCloseTo(1);
    expect(embedder.model).toBe('hashing-256');
  });

  it('puts texts that share words closer than unrelated ones', async () => {
    const related = await sim('What tea does the user drink?', 'Prefers green tea');
    const unrelated = await sim('What tea does the user drink?', 'Works night shifts');
    expect(related).toBeGreaterThan(0.2);
    expect(related).toBeGreaterThan(unrelated + 0.2);
  });

  it('matches simple plurals and ignores stopwords', async () => {
    expect(contentWords('The cats and a dog')).toEqual(['cat', 'dog']);
    expect(await sim('cats', 'cat')).toBeCloseTo(1);
  });

  it('maps text without content words to the zero vector', async () => {
    const [v] = await embedder.embed(['the and of']);
    expect(v?.every((x) => x === 0)).toBe(true);
  });
});
