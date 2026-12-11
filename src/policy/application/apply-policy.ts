import { Inject, Injectable } from '@nestjs/common';
import {
  ConcurrentWriteError,
  Clock,
  IdGenerator,
  MemoryRepository,
} from '../../memories/application/ports.js';
import { stampFrom } from '../../memories/application/memory-use-cases.js';
import { Memory, type EventStamp } from '../../memories/domain/memory.js';
import {
  Importance,
  MemoryContent,
  MemoryId,
  Provenance,
  type SubjectId,
  type TenantId,
} from '../../memories/domain/value-objects.js';
import type { CandidateFact, CandidateSource } from '../domain/candidate-fact.js';
import type { Comparison } from '../domain/comparison.js';
import type { MergeOutput, PolicyDecision } from '../domain/decision.js';
import { decide, settleMerge, type PolicySettings, type Verdict } from '../domain/policy.js';
import { DecisionLedger, FactComparator, FactMerger, POLICY_SETTINGS } from './ports.js';

export interface ApplyPolicyCommand {
  readonly tenantId: TenantId;
  readonly subjectId: SubjectId;
  readonly candidate: CandidateFact;
  readonly source: CandidateSource;
}

interface Context extends ApplyPolicyCommand {
  readonly provenance: Provenance;
  readonly stamp: EventStamp;
}

/** A verdict ready to apply: a merge carries the statement its target takes. */
type FinalVerdict =
  | Exclude<Verdict, { kind: 'merge' }>
  | (Extract<Verdict, { kind: 'merge' }> & { readonly mergedContent: string });

interface Settled {
  readonly verdict: FinalVerdict;
  readonly merge: MergeOutput | null;
}

/**
 * Runs one candidate fact through the write policy: compares it with the subject's active
 * memories, decides, asks the merger for the statement when the verdict is a merge, applies the
 * verdict to the memory aggregates and records the decision together with the events it caused.
 */
@Injectable()
export class ApplyPolicy {
  constructor(
    private readonly memories: MemoryRepository,
    private readonly comparator: FactComparator,
    private readonly merger: FactMerger,
    private readonly ledger: DecisionLedger,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    @Inject(POLICY_SETTINGS) private readonly settings: PolicySettings,
  ) {}

  async execute(command: ApplyPolicyCommand): Promise<PolicyDecision> {
    const { tenantId, subjectId, candidate } = command;
    const active = await this.memories.list({ tenantId, subjectId, statuses: ['active'] });
    const comparisons = await this.comparator.compare(candidate, active);
    const { verdict, merge } = await this.settle(
      decide(candidate, comparisons, this.settings),
      candidate.content,
      comparisons,
    );

    const decisionId = this.ids.next();
    const stamp = stampFrom(this.clock, this.ids);
    const context = {
      ...command,
      provenance: Provenance('policy', verdict.reason, decisionId),
      stamp,
    };
    const touched = await this.applyVerdict(verdict, context);

    const decision: PolicyDecision = {
      decisionId,
      tenantId,
      subjectId,
      occurredAt: stamp.occurredAt,
      inputs: { candidate, source: command.source, comparisons },
      kind: verdict.kind,
      reason: verdict.reason,
      merge,
      targetMemoryId: verdict.kind === 'add' ? null : verdict.targetId,
      affectedMemoryIds: touched.map((m) => m.snapshot.id),
    };
    await this.ledger.commit(decision, touched);
    return decision;
  }

  /** A merge needs its statement before it is final: one that does not fit becomes an add. */
  private async settle(
    verdict: Verdict,
    candidate: string,
    comparisons: readonly Comparison[],
  ): Promise<Settled> {
    if (verdict.kind !== 'merge') return { verdict, merge: null };
    const stored = comparisons.find((c) => c.memoryId === verdict.targetId);
    if (stored === undefined) throw new ConcurrentWriteError(verdict.targetId);
    const merge = await this.merger.merge(stored.content, candidate);
    const settled = settleMerge(verdict, merge.content);
    return {
      verdict: settled.kind === 'merge' ? { ...settled, mergedContent: merge.content } : settled,
      merge,
    };
  }

  /** Applies the verdict to the aggregates and returns every memory it changed. */
  private async applyVerdict(verdict: FinalVerdict, ctx: Context): Promise<Memory[]> {
    switch (verdict.kind) {
      case 'reject':
        return [];
      case 'add':
        return [this.newMemory(ctx)];
      case 'update': {
        const target = await this.load(ctx.tenantId, verdict.targetId);
        target.update(
          ctx.candidate.content,
          ctx.candidate.importance,
          ctx.provenance,
          ctx.stamp,
          ctx.candidate.statedAt,
        );
        return [target];
      }
      case 'merge': {
        const target = await this.load(ctx.tenantId, verdict.targetId);
        const incoming = this.newMemory(ctx);
        const importance = Math.max(target.snapshot.importance, ctx.candidate.importance);
        target.absorb(
          incoming,
          MemoryContent(verdict.mergedContent),
          Importance(importance),
          ctx.provenance,
          ctx.stamp,
          mergedStatedAt(target.snapshot.statedAt, ctx.candidate.statedAt),
        );
        return [incoming, target];
      }
      case 'contradiction': {
        const target = await this.load(ctx.tenantId, verdict.targetId);
        const incoming = this.newMemory(ctx);
        incoming.markContradiction(target, ctx.provenance, ctx.stamp);
        target.markContradiction(incoming, ctx.provenance, ctx.stamp);
        return [incoming, target];
      }
    }
  }

  private newMemory(ctx: Context): Memory {
    return Memory.add(
      {
        id: MemoryId(this.ids.next()),
        tenantId: ctx.tenantId,
        subjectId: ctx.subjectId,
        content: ctx.candidate.content,
        importance: ctx.candidate.importance,
        provenance: ctx.provenance,
        statedAt: ctx.candidate.statedAt,
      },
      ctx.stamp,
    );
  }

  /** The target was active a moment ago; if it is gone now, another writer got there first. */
  private async load(tenantId: TenantId, id: MemoryId): Promise<Memory> {
    const memory = await this.memories.findById(tenantId, id);
    if (memory === null) {
      throw new ConcurrentWriteError(id);
    }
    return memory;
  }
}

/**
 * A merge holds both statements, so it was said when the later one was. A candidate without a
 * time is said now, which is the default for the merge event too.
 */
function mergedStatedAt(target: Date, candidate: Date | undefined): Date | undefined {
  if (candidate === undefined) return undefined;
  return candidate.getTime() >= target.getTime() ? candidate : target;
}

@Injectable()
export class ListDecisions {
  constructor(private readonly ledger: DecisionLedger) {}

  execute(tenantId: TenantId, subjectId: SubjectId): Promise<PolicyDecision[]> {
    return this.ledger.list(tenantId, subjectId);
  }
}
