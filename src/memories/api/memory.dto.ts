import { z } from 'zod';
import type { MemorySnapshot } from '../domain/memory.js';
import type { MemoryEvent } from '../domain/memory-events.js';

export const addMemoryBody = z.object({
  subjectId: z.string().min(1),
  content: z.string().min(1),
  importance: z.number().min(0).max(1).default(0.5),
  reason: z.string().min(1),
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
