import { Injectable } from '@nestjs/common';
import { AnnIndex, Embedder, type AnnIndexOutcome } from './ports.js';

export interface PrepareAnnIndexResult {
  readonly model: string;
  /** `skipped`: the embedder does not state its dimension, so recall scans exactly. */
  readonly outcome: AnnIndexOutcome | 'skipped';
}

/** Makes sure the configured embedder's vectors have an approximate nearest-neighbour index. */
@Injectable()
export class PrepareAnnIndex {
  constructor(
    private readonly index: AnnIndex,
    private readonly embedder: Embedder,
  ) {}

  async execute(): Promise<PrepareAnnIndexResult> {
    const { model, dimensions } = this.embedder;
    if (dimensions === undefined) return { model, outcome: 'skipped' };
    return { model, outcome: await this.index.ensure(model, dimensions) };
  }
}
