import { Injectable } from '@nestjs/common';
import { IdGenerator } from '../../memories/application/ports.js';
import {
  Importance,
  MemoryContent,
  SubjectId,
  TenantId,
} from '../../memories/domain/value-objects.js';
import { ApplyPolicy } from '../../policy/application/apply-policy.js';
import type { PolicyDecision } from '../../policy/domain/decision.js';
import { statedAtOf, type ConversationTurn } from '../domain/conversation.js';
import { FactExtractor } from './ports.js';

export interface IngestConversationCommand {
  readonly tenantId: string;
  readonly subjectId: string;
  readonly turns: readonly ConversationTurn[];
}

export interface IngestConversationResult {
  readonly extractionId: string;
  /** One decision per extracted fact, in extraction order. */
  readonly decisions: PolicyDecision[];
}

/**
 * Extracts candidate facts from a conversation and runs each through the write policy, in order,
 * so a later fact is compared with what an earlier one just wrote.
 */
@Injectable()
export class IngestConversation {
  constructor(
    private readonly extractor: FactExtractor,
    private readonly policy: ApplyPolicy,
    private readonly ids: IdGenerator,
  ) {}

  async execute(command: IngestConversationCommand): Promise<IngestConversationResult> {
    const tenantId = TenantId(command.tenantId);
    const subjectId = SubjectId(command.subjectId);
    const extractionId = this.ids.next();
    const facts = await this.extractor.extract(command.turns);

    const decisions: PolicyDecision[] = [];
    for (const fact of facts) {
      decisions.push(
        await this.policy.execute({
          tenantId,
          subjectId,
          candidate: {
            content: MemoryContent(fact.content),
            importance: Importance(fact.importance),
            statedAt: statedAtOf(command.turns, fact.turnIndex),
          },
          source: { extractionId, turnIndex: fact.turnIndex },
        }),
      );
    }
    return { extractionId, decisions };
  }
}
