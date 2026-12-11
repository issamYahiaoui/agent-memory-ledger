import { Injectable } from '@nestjs/common';
import { recordDecision } from '../../telemetry/metrics.js';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { commitInTransaction } from '../../memories/adapters/drizzle-memory.repository.js';
import type { Memory } from '../../memories/domain/memory.js';
import {
  Importance,
  MemoryContent,
  MemoryId,
  SubjectId,
  TenantId,
} from '../../memories/domain/value-objects.js';
import { SqlDatabase } from '../../shared/database/sql-database.js';
import { policyDecisions } from '../../shared/database/schema.js';
import { DecisionLedger } from '../application/ports.js';
import { RELATIONS } from '../domain/comparison.js';
import type { PolicyDecision } from '../domain/decision.js';
import { DECISION_KINDS } from '../domain/policy.js';

type DecisionRow = typeof policyDecisions.$inferSelect;

/** Shape of the `inputs` column, checked on the way out of the database. */
const storedInputs = z.object({
  candidate: z.object({
    content: z.string(),
    importance: z.number(),
    statedAt: z.iso.datetime({ offset: true }).optional(),
  }),
  source: z.object({ extractionId: z.string(), turnIndex: z.number().int().nullable() }),
  comparisons: z.array(
    z.object({
      memoryId: z.string(),
      content: z.string(),
      similarity: z.number(),
      relation: z.enum(RELATIONS),
    }),
  ),
});

/** Shape of the `merge` column: null for every decision without a merger's statement. */
const storedMerge = z.object({ content: z.string(), merger: z.string() }).nullable();

/** Postgres adapter: decisions and the memory events they cause commit in one transaction. */
@Injectable()
export class DrizzleDecisionLedger extends DecisionLedger {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  async commit(decision: PolicyDecision, memories: readonly Memory[]): Promise<void> {
    await commitInTransaction(this.database, memories, async (tx) => {
      await tx.insert(policyDecisions).values(toRow(decision));
    });
    recordDecision(decision.kind);
  }

  async list(tenantId: TenantId, subjectId: SubjectId): Promise<PolicyDecision[]> {
    const rows = await this.database.db
      .select()
      .from(policyDecisions)
      .where(and(eq(policyDecisions.tenantId, tenantId), eq(policyDecisions.subjectId, subjectId)))
      .orderBy(asc(policyDecisions.position));
    return rows.map(toDecision);
  }
}

function toRow(d: PolicyDecision): typeof policyDecisions.$inferInsert {
  return {
    decisionId: d.decisionId,
    tenantId: d.tenantId,
    subjectId: d.subjectId,
    kind: d.kind,
    reason: d.reason,
    targetMemoryId: d.targetMemoryId,
    affectedMemoryIds: [...d.affectedMemoryIds],
    inputs: d.inputs,
    merge: d.merge,
    occurredAt: d.occurredAt,
  };
}

function toDecision(row: DecisionRow): PolicyDecision {
  const inputs = storedInputs.parse(row.inputs);
  return {
    decisionId: row.decisionId,
    tenantId: TenantId(row.tenantId),
    subjectId: SubjectId(row.subjectId),
    occurredAt: row.occurredAt,
    inputs: {
      candidate: {
        content: MemoryContent(inputs.candidate.content),
        importance: Importance(inputs.candidate.importance),
        ...(inputs.candidate.statedAt === undefined
          ? {}
          : { statedAt: new Date(inputs.candidate.statedAt) }),
      },
      source: inputs.source,
      comparisons: inputs.comparisons.map((c) => ({ ...c, memoryId: MemoryId(c.memoryId) })),
    },
    kind: z.enum(DECISION_KINDS).parse(row.kind),
    reason: row.reason,
    merge: storedMerge.parse(row.merge),
    targetMemoryId: row.targetMemoryId === null ? null : MemoryId(row.targetMemoryId),
    affectedMemoryIds: row.affectedMemoryIds.map(MemoryId),
  };
}
