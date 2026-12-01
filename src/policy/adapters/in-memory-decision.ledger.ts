import type { MemoryRepository } from '../../memories/application/ports.js';
import type { Memory } from '../../memories/domain/memory.js';
import type { SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import { DecisionLedger } from '../application/ports.js';
import type { PolicyDecision } from '../domain/decision.js';

/** Deterministic fake of the decision ledger, writing memories through the in-memory repository. */
export class InMemoryDecisionLedger extends DecisionLedger {
  private readonly decisions: PolicyDecision[] = [];

  constructor(private readonly memories: MemoryRepository) {
    super();
  }

  async commit(decision: PolicyDecision, memories: readonly Memory[]): Promise<void> {
    await this.memories.save(...memories);
    this.decisions.push(decision);
  }

  list(tenantId: TenantId, subjectId: SubjectId): Promise<PolicyDecision[]> {
    return Promise.resolve(
      this.decisions.filter((d) => d.tenantId === tenantId && d.subjectId === subjectId),
    );
  }
}
