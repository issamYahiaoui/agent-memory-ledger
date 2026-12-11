import { FactMerger } from '../application/ports.js';
import type { MergeOutput } from '../domain/decision.js';

/** Test double of a rewriting merger: answers one fixed statement and remembers what it got. */
export class FixedFactMerger extends FactMerger {
  readonly calls: { stored: string; candidate: string }[] = [];

  constructor(
    private readonly statement: string,
    private readonly name = 'fixed',
  ) {
    super();
  }

  merge(stored: string, candidate: string): Promise<MergeOutput> {
    this.calls.push({ stored, candidate });
    return Promise.resolve({ content: this.statement, merger: this.name });
  }
}
