import type {
  Importance,
  MemoryContent,
  MemoryId,
  Provenance,
  SubjectId,
  TenantId,
} from './value-objects.js';

/**
 * The facts the ledger records. Each event is immutable once appended and carries the
 * provenance (actor and reason) of the decision that produced it.
 *
 * `statedAt` is when the fact was said (an ISO 8601 timestamp), recorded when the caller knew
 * it, for example from a dated conversation. Without it the fact counts as said when the event
 * was written. It is a string so the event reads back from JSON exactly as it was written.
 */
export interface MemoryEventDataByType {
  MemoryAdded: {
    subjectId: SubjectId;
    content: MemoryContent;
    importance: Importance;
    provenance: Provenance;
    statedAt?: string;
  };
  MemoryUpdated: {
    previousContent: MemoryContent;
    content: MemoryContent;
    importance: Importance;
    provenance: Provenance;
    statedAt?: string;
  };
  /** Recorded on the surviving memory when it absorbs another one. */
  MemoryMerged: {
    absorbedMemoryId: MemoryId;
    previousContent: MemoryContent;
    content: MemoryContent;
    importance: Importance;
    provenance: Provenance;
    statedAt?: string;
  };
  /** Recorded on the absorbed memory; it stops taking part in recall. */
  MemorySuperseded: {
    supersededBy: MemoryId;
    provenance: Provenance;
  };
  MemoryContradictionMarked: {
    conflictingMemoryId: MemoryId;
    provenance: Provenance;
  };
  MemoryForgotten: {
    provenance: Provenance;
  };
}

export type MemoryEventType = keyof MemoryEventDataByType;

export const MEMORY_EVENT_TYPES: readonly MemoryEventType[] = [
  'MemoryAdded',
  'MemoryUpdated',
  'MemoryMerged',
  'MemorySuperseded',
  'MemoryContradictionMarked',
  'MemoryForgotten',
];

interface EventEnvelope<T extends MemoryEventType> {
  readonly eventId: string;
  readonly type: T;
  readonly tenantId: TenantId;
  readonly memoryId: MemoryId;
  /** Version of the memory after this event, starting at 1. */
  readonly sequence: number;
  readonly occurredAt: Date;
  readonly data: Readonly<MemoryEventDataByType[T]>;
}

export type MemoryEvent = { [T in MemoryEventType]: EventEnvelope<T> }[MemoryEventType];

export type MemoryEventOf<T extends MemoryEventType> = Extract<MemoryEvent, { type: T }>;
