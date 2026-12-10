import { InMemoryMemoryRepository } from '../../memories/adapters/in-memory-memory.repository.js';
import { FixedClock, SequentialIds } from '../../memories/testing/fixtures.js';
import {
  Importance,
  MemoryContent,
  SubjectId,
  TenantId,
} from '../../memories/domain/value-objects.js';
import { InMemoryDecisionLedger } from '../adapters/in-memory-decision.ledger.js';
import { LexicalFactComparator } from '../adapters/lexical-fact.comparator.js';
import { ApplyPolicy } from '../application/apply-policy.js';
import type { PolicyDecision } from '../domain/decision.js';
import { DEFAULT_POLICY_SETTINGS } from '../domain/policy.js';

/** ApplyPolicy wired to deterministic fakes, plus a shorthand to offer it one fact. */
export function policyHarness() {
  const memories = new InMemoryMemoryRepository();
  const ledger = new InMemoryDecisionLedger(memories);
  const ids = new SequentialIds();
  const policy = new ApplyPolicy(
    memories,
    new LexicalFactComparator(),
    ledger,
    new FixedClock(),
    ids,
    DEFAULT_POLICY_SETTINGS,
  );
  const tenantId = TenantId('tenant-a');
  const subjectId = SubjectId('user-1');
  const offer = (
    content: string,
    importance = 0.5,
    tenant = tenantId,
    statedAt?: Date,
  ): Promise<PolicyDecision> =>
    policy.execute({
      tenantId: tenant,
      subjectId,
      candidate: { content: MemoryContent(content), importance: Importance(importance), statedAt },
      source: { extractionId: 'extraction-1', turnIndex: 0 },
    });
  return { memories, ledger, ids, policy, tenantId, subjectId, offer };
}
