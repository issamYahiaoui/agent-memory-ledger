import { AnnIndex, type AnnIndexOutcome } from '../application/ports.js';

/** Deterministic fake: remembers which indexes exist, for unit tests. */
export class InMemoryAnnIndex extends AnnIndex {
  readonly indexes = new Set<string>();

  constructor(private readonly maxDimensions = 2000) {
    super();
  }

  ensure(model: string, dimensions: number): Promise<AnnIndexOutcome> {
    if (dimensions > this.maxDimensions) return Promise.resolve('unsupported');
    const key = `${model}/${dimensions.toString()}`;
    if (this.indexes.has(key)) return Promise.resolve('exists');
    this.indexes.add(key);
    return Promise.resolve('created');
  }
}
