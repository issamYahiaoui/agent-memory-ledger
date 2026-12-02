import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { Embedder } from '../../retrieval/application/ports.js';
import { cosine } from '../../retrieval/domain/scoring.js';
import { FactComparator } from '../application/ports.js';
import type { CandidateFact } from '../domain/candidate-fact.js';
import type { Comparison, Relation } from '../domain/comparison.js';
import { isSubset, isValueChange, parseStatement, type Statement } from '../domain/statement.js';

export interface EmbeddingThresholds {
  /** Below this cosine similarity two statements are unrelated. */
  readonly related: number;
  /** At or above this, with the same polarity, the candidate is a duplicate (a paraphrase). */
  readonly duplicate: number;
  /** At or above this, with opposite polarity, the candidate contradicts the memory. */
  readonly contradiction: number;
}

/**
 * Calibrated on the hashing embedder; a real model spreads cosines differently, so the related
 * and duplicate thresholds are configurable (`POLICY_RELATED_SIMILARITY`,
 * `POLICY_DUPLICATE_SIMILARITY`).
 */
export const DEFAULT_EMBEDDING_THRESHOLDS: EmbeddingThresholds = {
  related: 0.5,
  duplicate: 0.85,
  contradiction: 0.6,
};

/** Vectors kept per comparator, so a subject's memories are not embedded again on every write. */
const CACHE_LIMIT = 10_000;

/**
 * Relates facts by the cosine similarity of their embeddings, so a paraphrase with few shared
 * words is still a duplicate. Embeddings do not see negation or a changed value well ("lives in
 * Paris" sits close to "lives in Lyon"), so the statement's polarity and a one-value change
 * decide contradiction once the two are related.
 */
export class EmbeddingFactComparator extends FactComparator {
  private readonly cache = new Map<string, readonly number[]>();

  constructor(
    private readonly embedder: Embedder,
    private readonly thresholds: EmbeddingThresholds = DEFAULT_EMBEDDING_THRESHOLDS,
  ) {
    super();
  }

  async compare(
    candidate: CandidateFact,
    memories: readonly MemorySnapshot[],
  ): Promise<Comparison[]> {
    const vectors = await this.vectors([candidate.content, ...memories.map((m) => m.content)]);
    const query = vectors.get(candidate.content) ?? [];
    const incoming = parseStatement(candidate.content);
    return memories.map((memory) => {
      const similarity = round(Math.max(0, cosine(query, vectors.get(memory.content) ?? [])));
      return {
        memoryId: memory.id,
        content: memory.content,
        similarity,
        relation: this.relate(incoming, parseStatement(memory.content), similarity),
      };
    });
  }

  private relate(incoming: Statement, stored: Statement, similarity: number): Relation {
    const t = this.thresholds;
    if (similarity < t.related) return 'unrelated';
    if (incoming.polarity !== stored.polarity) {
      return similarity >= t.contradiction ? 'contradiction' : 'unrelated';
    }
    if (isValueChange(incoming, stored)) return 'contradiction';
    if (similarity >= t.duplicate) return 'duplicate';
    if (isSubset(stored.terms, incoming.terms)) return 'refinement';
    return 'complement';
  }

  /** Embeds the texts not seen before in one call and returns a vector for every text. */
  private async vectors(texts: readonly string[]): Promise<Map<string, readonly number[]>> {
    const found = new Map<string, readonly number[]>();
    const missing: string[] = [];
    for (const text of new Set(texts)) {
      const cached = this.cache.get(text);
      if (cached === undefined) missing.push(text);
      else found.set(text, cached);
    }
    if (missing.length > 0) {
      const embedded = await this.embedder.embed(missing);
      missing.forEach((text, i) => {
        const vector = embedded[i] ?? [];
        found.set(text, vector);
        this.remember(text, vector);
      });
    }
    return found;
  }

  private remember(text: string, vector: readonly number[]): void {
    if (this.cache.size >= CACHE_LIMIT) {
      const oldest = this.cache.keys().next();
      if (oldest.done !== true) this.cache.delete(oldest.value);
    }
    this.cache.set(text, vector);
  }
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
