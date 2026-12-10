import { Injectable } from '@nestjs/common';
import { Tool, type McpContext } from '@nestjs/mcp';
import { z } from 'zod';
import { mcpTenant, type AuthenticatedRequest } from '../auth/api/auth.decorators.js';
import { ForgetMemory } from '../memories/application/forget-memory.js';
import { toForgetResponse, type ForgetMemoryResponse } from '../memories/api/memory.dto.js';
import { RememberFact } from '../policy/application/remember-fact.js';
import { Recall } from '../retrieval/application/recall.js';
import {
  RECALL_MAX_LIMIT,
  toRecallResponse,
  type RecallResponse,
} from '../retrieval/api/recall.dto.js';

type Ctx = McpContext<AuthenticatedRequest>;

const subjectId = z
  .string()
  .min(1)
  .describe('Who the memory is about: the end user or agent id, as your app names it');

export const rememberInput = z.object({
  subjectId,
  content: z
    .string()
    .min(1)
    .max(4000)
    .describe('One self-contained fact in the third person, e.g. "Prefers metric units"'),
  importance: z
    .number()
    .min(0)
    .max(1)
    .default(0.5)
    .describe('0 = trivia, 1 = critical (an allergy, a hard constraint)'),
  statedAt: z.iso
    .datetime({ offset: true })
    .optional()
    .describe(
      'When the fact was said, as an ISO 8601 date-time with a zone; leave out for now. Recall recency counts from it',
    ),
});

export const recallInput = z.object({
  subjectId,
  query: z.string().min(1).max(4000).describe('What you want to know, in plain words'),
  limit: z.number().int().min(1).max(RECALL_MAX_LIMIT).default(5),
});

export const forgetInput = z.object({
  memoryId: z.uuid().describe('The id of the memory, from recall'),
  reason: z.string().min(1).describe('Why it must be forgotten; kept in the ledger'),
  confirmationToken: z
    .string()
    .min(1)
    .optional()
    .describe('Leave out to get a preview and a token; send the token back to forget'),
});

export interface RememberOutput {
  decisionId: string;
  decision: string;
  reason: string;
  memoryIds: string[];
}

/** The MCP surface: thin adapters from tool calls to the same use cases the HTTP API uses. */
@Injectable()
export class LedgerTools {
  constructor(
    private readonly rememberFact: RememberFact,
    private readonly recallUseCase: Recall,
    private readonly forgetMemory: ForgetMemory,
  ) {}

  @Tool({
    description:
      'Store a fact about a subject. The write policy decides: add, update, merge, reject (duplicate or too unimportant) or contradiction; the decision and its reason are recorded.',
    inputSchema: rememberInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  })
  async remember(input: z.infer<typeof rememberInput>, ctx: Ctx): Promise<RememberOutput> {
    const { statedAt, ...fact } = input;
    const decision = await this.rememberFact.execute({
      tenantId: mcpTenant(ctx.request),
      ...fact,
      statedAt: statedAt === undefined ? undefined : new Date(statedAt),
    });
    return {
      decisionId: decision.decisionId,
      decision: decision.kind,
      reason: decision.reason,
      memoryIds: [...decision.affectedMemoryIds],
    };
  }

  @Tool({
    description:
      'Recall the memories about a subject that best answer a query. Each result has its score and the breakdown: similarity, recency and importance, each with value, weight and contribution.',
    inputSchema: recallInput,
    annotations: { readOnlyHint: true, openWorldHint: false },
  })
  async recall(input: z.infer<typeof recallInput>, ctx: Ctx): Promise<RecallResponse> {
    return toRecallResponse(
      await this.recallUseCase.execute({ tenantId: mcpTenant(ctx.request), ...input }),
    );
  }

  @Tool({
    description:
      'Forget a memory: its content is erased, the ledger keeps the event and the reason. Destructive, so call it twice: first without confirmationToken to see what would be forgotten, then with the token it returned (valid 5 minutes, for that memory version only).',
    inputSchema: forgetInput,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  })
  async forget(input: z.infer<typeof forgetInput>, ctx: Ctx): Promise<ForgetMemoryResponse> {
    return toForgetResponse(
      await this.forgetMemory.execute({ tenantId: mcpTenant(ctx.request), ...input }),
    );
  }
}
