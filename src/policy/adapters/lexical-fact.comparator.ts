import { Injectable } from '@nestjs/common';
import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { FactComparator } from '../application/ports.js';
import type { CandidateFact } from '../domain/candidate-fact.js';
import type { Comparison, Relation } from '../domain/comparison.js';
import { isSubset, jaccard, parseStatement, type Statement } from '../domain/statement.js';

export interface LexicalThresholds {
  /** Below this Jaccard similarity two statements are unrelated. */
  readonly related: number;
  /** At or above this, with the same polarity, the candidate is a duplicate. */
  readonly duplicate: number;
  /** At or above this, with opposite polarity, the candidate contradicts the memory. */
  readonly contradiction: number;
}

export const DEFAULT_LEXICAL_THRESHOLDS: LexicalThresholds = {
  related: 0.25,
  duplicate: 0.9,
  contradiction: 0.5,
};

/**
 * Deterministic comparator on word overlap (Jaccard over content words) plus a polarity check
 * (negations and like/dislike verbs). Needs no model and no network, which makes it the default
 * and the fake for tests. It cannot see paraphrases that share few words, and reads a changed value
 * ("lives in Paris" against "lives in Lyon") as a complement to merge; `EmbeddingFactComparator`
 * handles both.
 */
@Injectable()
export class LexicalFactComparator extends FactComparator {
  constructor(private readonly thresholds: LexicalThresholds = DEFAULT_LEXICAL_THRESHOLDS) {
    super();
  }

  compare(candidate: CandidateFact, memories: readonly MemorySnapshot[]): Promise<Comparison[]> {
    const incoming = parseStatement(candidate.content);
    return Promise.resolve(
      memories.map((memory) => {
        const stored = parseStatement(memory.content);
        const similarity = round(jaccard(incoming.terms, stored.terms));
        return {
          memoryId: memory.id,
          content: memory.content,
          similarity,
          relation: this.relate(incoming, stored, similarity),
        };
      }),
    );
  }

  private relate(incoming: Statement, stored: Statement, similarity: number): Relation {
    const t = this.thresholds;
    if (similarity < t.related) return 'unrelated';
    if (incoming.polarity !== stored.polarity) {
      return similarity >= t.contradiction ? 'contradiction' : 'unrelated';
    }
    if (similarity >= t.duplicate) return 'duplicate';
    if (isSubset(stored.terms, incoming.terms)) return 'refinement';
    return 'complement';
  }
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
