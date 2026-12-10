import { Injectable } from '@nestjs/common';
import { IdGenerator } from '../../memories/application/ports.js';
import {
  Importance,
  MemoryContent,
  SubjectId,
  TenantId,
} from '../../memories/domain/value-objects.js';
import type { PolicyDecision } from '../domain/decision.js';
import { ApplyPolicy } from './apply-policy.js';

export interface RememberFactCommand {
  readonly tenantId: string;
  readonly subjectId: string;
  readonly content: string;
  readonly importance: number;
  /** When the fact was said, if the agent knows; defaults to now. */
  readonly statedAt?: Date | undefined;
}

/**
 * A fact an agent states directly (the MCP `remember` tool). It goes through the same write
 * policy as extracted facts, so a duplicate is rejected and a contradiction is marked, and the
 * decision is recorded with its reason.
 */
@Injectable()
export class RememberFact {
  constructor(
    private readonly policy: ApplyPolicy,
    private readonly ids: IdGenerator,
  ) {}

  async execute(command: RememberFactCommand): Promise<PolicyDecision> {
    return this.policy.execute({
      tenantId: TenantId(command.tenantId),
      subjectId: SubjectId(command.subjectId),
      candidate: {
        content: MemoryContent(command.content),
        importance: Importance(command.importance),
        statedAt: command.statedAt,
      },
      source: { extractionId: this.ids.next(), turnIndex: null },
    });
  }
}
