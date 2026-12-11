import { CONTENT_MAX_LENGTH, type MemoryId } from '../../memories/domain/value-objects.js';
import type { CandidateFact } from './candidate-fact.js';
import type { Comparison } from './comparison.js';

export const DECISION_KINDS = ['add', 'update', 'merge', 'reject', 'contradiction'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

/** What the policy decided for one candidate, with the memory it acts on and why. */
export type Verdict =
  | { readonly kind: 'add'; readonly reason: string }
  | { readonly kind: 'update'; readonly targetId: MemoryId; readonly reason: string }
  | { readonly kind: 'merge'; readonly targetId: MemoryId; readonly reason: string }
  | { readonly kind: 'reject'; readonly targetId: MemoryId | null; readonly reason: string }
  | { readonly kind: 'contradiction'; readonly targetId: MemoryId; readonly reason: string };

export interface PolicySettings {
  /** Candidates less important than this are not worth remembering. */
  readonly minImportance: number;
}

export const DEFAULT_POLICY_SETTINGS: PolicySettings = { minImportance: 0.2 };

/**
 * The write policy. Pure: the same candidate and comparisons always give the same verdict.
 *
 * 1. A candidate below `minImportance` is rejected.
 * 2. Otherwise the policy acts on the most similar memory that is related at all; ties go to the
 *    memory listed first. With no related memory the candidate is added.
 * 3. That memory's relation picks the verdict: duplicate rejects, refinement updates, complement
 *    merges, contradiction adds the candidate and marks both as contradicting.
 *
 * A merge names its target only: the merged statement comes from a `FactMerger`, and
 * `settleMerge` decides whether it fits.
 */
export function decide(
  candidate: CandidateFact,
  comparisons: readonly Comparison[],
  settings: PolicySettings = DEFAULT_POLICY_SETTINGS,
): Verdict {
  if (candidate.importance < settings.minImportance) {
    return {
      kind: 'reject',
      targetId: null,
      reason: `importance ${fmt(candidate.importance)} is below the minimum of ${fmt(settings.minImportance)}`,
    };
  }
  const match = closestRelated(comparisons);
  if (match === null) {
    return { kind: 'add', reason: 'no stored memory is related to this fact' };
  }
  const about = `memory ${match.memoryId} (similarity ${fmt(match.similarity)})`;
  switch (match.relation) {
    case 'duplicate':
      return { kind: 'reject', targetId: match.memoryId, reason: `duplicate of ${about}` };
    case 'refinement':
      return { kind: 'update', targetId: match.memoryId, reason: `refines ${about}` };
    case 'contradiction':
      return { kind: 'contradiction', targetId: match.memoryId, reason: `contradicts ${about}` };
    case 'complement':
      return { kind: 'merge', targetId: match.memoryId, reason: `complements ${about}` };
    case 'unrelated':
      return { kind: 'add', reason: 'no stored memory is related to this fact' };
  }
}

function closestRelated(comparisons: readonly Comparison[]): Comparison | null {
  let best: Comparison | null = null;
  for (const comparison of comparisons) {
    if (comparison.relation === 'unrelated') continue;
    if (best === null || comparison.similarity > best.similarity) best = comparison;
  }
  return best;
}

/**
 * A merge verdict once its statement is known: kept when the statement fits in one memory,
 * otherwise turned into an add of the candidate, with the reason saying why.
 */
export function settleMerge(
  verdict: Extract<Verdict, { kind: 'merge' }>,
  mergedContent: string,
): Verdict {
  if (mergedContent.trim().length > CONTENT_MAX_LENGTH) {
    return { kind: 'add', reason: `${verdict.reason}, but the merge would be too long` };
  }
  return verdict;
}

/** Joins two statements of one topic, keeping the stored wording first. */
export function mergeContent(stored: string, candidate: string): string {
  const head = stored.trim().replace(/[.;,\s]+$/u, '');
  return `${head}; ${candidate.trim()}`;
}

function fmt(n: number): string {
  return n.toFixed(2);
}
