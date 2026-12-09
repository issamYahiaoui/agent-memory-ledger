import { setTimeout as sleep } from 'node:timers/promises';
import { Embedder } from '../retrieval/application/ports.js';

/**
 * Wraps an embedder with a known, fixed delay per call: the benchmark subtracts it to report the
 * service's own overhead separately from the provider's.
 */
export class DelayedEmbedder extends Embedder {
  readonly model: string;
  readonly dimensions: number | undefined;

  constructor(
    private readonly inner: Embedder,
    readonly delayMs: number,
  ) {
    super();
    this.model = inner.model;
    this.dimensions = inner.dimensions;
  }

  async embed(texts: readonly string[]): Promise<number[][]> {
    await sleep(this.delayMs);
    return this.inner.embed(texts);
  }
}
