import { HashingEmbedder } from '../adapters/hashing.embedder.js';
import { InMemoryAnnIndex } from '../adapters/in-memory-ann.index.js';
import { Embedder } from './ports.js';
import { PrepareAnnIndex } from './prepare-ann-index.js';

class UnsizedEmbedder extends Embedder {
  readonly model = 'unsized';
  readonly dimensions = undefined;
  embed(): Promise<number[][]> {
    return Promise.resolve([]);
  }
}

describe('PrepareAnnIndex', () => {
  it('creates the index for the embedder once, then finds it', async () => {
    const index = new InMemoryAnnIndex();
    const prepare = new PrepareAnnIndex(index, new HashingEmbedder());
    expect(await prepare.execute()).toEqual({ model: 'hashing-256', outcome: 'created' });
    expect(await prepare.execute()).toEqual({ model: 'hashing-256', outcome: 'exists' });
    expect([...index.indexes]).toEqual(['hashing-256/256']);
  });

  it('skips an embedder that does not state its dimension', async () => {
    const index = new InMemoryAnnIndex();
    expect(await new PrepareAnnIndex(index, new UnsizedEmbedder()).execute()).toEqual({
      model: 'unsized',
      outcome: 'skipped',
    });
    expect(index.indexes.size).toBe(0);
  });

  it('reports dimensions the index cannot hold', async () => {
    const prepare = new PrepareAnnIndex(new InMemoryAnnIndex(128), new HashingEmbedder(256));
    expect((await prepare.execute()).outcome).toBe('unsupported');
  });
});
