import type { Memory, MemorySnapshot } from '../../memories/domain/memory.js';
import type { SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import type { CandidateFact } from '../domain/candidate-fact.js';
import type { Comparison } from '../domain/comparison.js';
import type { MergeOutput, PolicyDecision } from '../domain/decision.js';
import type { PolicySettings } from '../domain/policy.js';

/**
 * Strategy that relates a candidate fact to stored memories. Returns one comparison per memory,
 * in the order given. Swappable: lexical today, embedding- or LLM-based later.
 */
export abstract class FactComparator {
  abstract compare(
    candidate: CandidateFact,
    memories: readonly MemorySnapshot[],
  ): Promise<Comparison[]>;
}

/**
 * Writes one statement out of a stored memory and a candidate that complements it. Swappable:
 * a deterministic join by default, a language model when configured.
 */
export abstract class FactMerger {
  abstract merge(stored: string, candidate: string): Promise<MergeOutput>;
}

/** The append-only decision ledger. */
export abstract class DecisionLedger {
  /**
   * Appends the decision and the memories' pending events in one transaction, so a memory never
   * changes without the decision that explains it. Throws `ConcurrentWriteError` on a lost race.
   */
  abstract commit(decision: PolicyDecision, memories: readonly Memory[]): Promise<void>;
  /** Decisions about one subject, oldest first. */
  abstract list(tenantId: TenantId, subjectId: SubjectId): Promise<PolicyDecision[]>;
}

export const POLICY_SETTINGS = Symbol('POLICY_SETTINGS');
export type { PolicySettings };
