import { Injectable } from '@nestjs/common';
import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { FactComparator } from '../application/ports.js';
import type { CandidateFact } from '../domain/candidate-fact.js';
import type { Comparison, Relation } from '../domain/comparison.js';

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

const STOPWORDS = new Set(
  'a an the and or but of to in on at for with from by about as is are was were be been being am it its this that these those there their they them he she his her him i me my we our you your user do does did has have had'.split(
    ' ',
  ),
);
const NEGATIONS = new Set(['not', 'no', 'never', 'nobody', 'nothing', 'neither', 'nor']);
const POSITIVE = new Set(
  'like likes liked love loves loved enjoy enjoys enjoyed prefer prefers preferred'.split(' '),
);
const NEGATIVE = new Set(
  'hate hates hated dislike dislikes disliked avoid avoids avoided'.split(' '),
);

interface Statement {
  readonly terms: ReadonlySet<string>;
  /** +1 affirms, -1 denies. */
  readonly polarity: 1 | -1;
}

/**
 * Deterministic comparator on word overlap (Jaccard over content words) plus a polarity check
 * (negations and like/dislike verbs). Needs no model and no network, which makes it the default
 * and the fake for tests. It cannot see paraphrases or value changes that share few words
 * ("lives in Paris" against "lives in Lyon" reads as unrelated); an embedding- or LLM-based
 * comparator behind the same port does.
 */
@Injectable()
export class LexicalFactComparator extends FactComparator {
  constructor(private readonly thresholds: LexicalThresholds = DEFAULT_LEXICAL_THRESHOLDS) {
    super();
  }

  compare(candidate: CandidateFact, memories: readonly MemorySnapshot[]): Promise<Comparison[]> {
    const incoming = parse(candidate.content);
    return Promise.resolve(
      memories.map((memory) => {
        const stored = parse(memory.content);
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

function parse(text: string): Statement {
  const words = text
    .toLowerCase()
    .replace(/n['’]t\b/gu, ' not')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 0);
  let polarity: 1 | -1 = 1;
  const terms = new Set<string>();
  for (const word of words) {
    if (NEGATIONS.has(word) || NEGATIVE.has(word)) {
      polarity = polarity === 1 ? -1 : 1;
    } else if (!POSITIVE.has(word) && !STOPWORDS.has(word)) {
      terms.add(stem(word));
    }
  }
  return { terms, polarity };
}

/** Crude stem: drops a plural or third-person "s" so "drinks" matches "drink". */
function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let shared = 0;
  for (const term of a) if (b.has(term)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function isSubset(small: ReadonlySet<string>, large: ReadonlySet<string>): boolean {
  for (const term of small) if (!large.has(term)) return false;
  return true;
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
