import { z } from 'zod';
import type { ForgetMemoryResult } from '../application/forget-memory.js';
import type { MemorySnapshot } from '../domain/memory.js';
import type { MemoryEvent } from '../domain/memory-events.js';

/** An ISO 8601 date-time with a zone (`Z` or an offset), as a `Date`. */
export const statedAtSchema = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const addMemoryBody = z.object({
  subjectId: z.string().min(1),
  content: z.string().min(1),
  importance: z.number().min(0).max(1).default(0.5),
  reason: z.string().min(1),
  /** When the fact was said; recall measures recency from it. Defaults to now. */
  statedAt: statedAtSchema.optional(),
});
export type AddMemoryBody = z.infer<typeof addMemoryBody>;

export const listMemoriesQuery = z.object({
  subjectId: z.string().min(1),
  includeInactive: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});
export type ListMemoriesQuery = z.infer<typeof listMemoriesQuery>;

export const memoryIdParam = z.uuid();

export const forgetMemoryBody = z.object({
  reason: z.string().min(1),
  /** Omit to get a preview and a token; send the token back to forget. */
  confirmationToken: z.string().min(1).optional(),
});
export type ForgetMemoryBody = z.infer<typeof forgetMemoryBody>;

export type ForgetMemoryResponse =
  | {
      status: 'confirmation_required';
      memory: MemoryResponse;
      confirmationToken: string;
      expiresAt: string;
    }
  | { status: 'forgotten'; memory: MemoryResponse };

export function toForgetResponse(r: ForgetMemoryResult): ForgetMemoryResponse {
  return r.status === 'forgotten'
    ? { status: r.status, memory: toMemoryResponse(r.memory) }
    : {
        status: r.status,
        memory: toMemoryResponse(r.memory),
        confirmationToken: r.confirmationToken,
        expiresAt: r.expiresAt.toISOString(),
      };
}

export interface MemoryResponse {
  id: string;
  subjectId: string;
  content: string;
  importance: number;
  status: string;
  supersededBy: string | null;
  contradicts: string[];
  version: number;
  createdAt: string;
  updatedAt: string;
  statedAt: string;
}

export interface LedgerEventResponse {
  eventId: string;
  type: string;
  memoryId: string;
  sequence: number;
  occurredAt: string;
  data: unknown;
}

export function toMemoryResponse(s: MemorySnapshot): MemoryResponse {
  return {
    id: s.id,
    subjectId: s.subjectId,
    content: s.content,
    importance: s.importance,
    status: s.status,
    supersededBy: s.supersededBy,
    contradicts: [...s.contradicts],
    version: s.version,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    statedAt: s.statedAt.toISOString(),
  };
}

export function toLedgerEventResponse(e: MemoryEvent): LedgerEventResponse {
  return {
    eventId: e.eventId,
    type: e.type,
    memoryId: e.memoryId,
    sequence: e.sequence,
    occurredAt: e.occurredAt.toISOString(),
    data: e.data,
  };
}
