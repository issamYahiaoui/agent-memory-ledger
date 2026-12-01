import type { MemoryId, SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import type { CandidateFact, CandidateSource } from './candidate-fact.js';
import type { Comparison } from './comparison.js';
import type { DecisionKind } from './policy.js';

/**
 * Domain event `PolicyDecisionRecorded`: one entry of the decision ledger. Immutable once
 * appended. It holds everything the policy saw (the inputs), what it decided and why, and the
 * memories the decision wrote to. Rejections are recorded too: they explain what was not stored.
 */
export interface PolicyDecision {
  readonly decisionId: string;
  readonly tenantId: TenantId;
  readonly subjectId: SubjectId;
  readonly occurredAt: Date;
  readonly inputs: {
    readonly candidate: CandidateFact;
    readonly source: CandidateSource;
    readonly comparisons: readonly Comparison[];
  };
  readonly kind: DecisionKind;
  readonly reason: string;
  /** The stored memory the decision acted on, or `null` (add, or a reject on importance). */
  readonly targetMemoryId: MemoryId | null;
  /** Every memory whose stream received an event from this decision. Empty for a reject. */
  readonly affectedMemoryIds: readonly MemoryId[];
}
