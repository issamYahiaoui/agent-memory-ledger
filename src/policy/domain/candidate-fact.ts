import type { Importance, MemoryContent } from '../../memories/domain/value-objects.js';

/** A fact proposed for memory, before the write policy has decided what to do with it. */
export interface CandidateFact {
  readonly content: MemoryContent;
  readonly importance: Importance;
  /** When the fact was said, if known (a dated conversation turn); else when it is written. */
  readonly statedAt?: Date | undefined;
}

/** Where a candidate came from, so a decision can be traced back to the conversation. */
export interface CandidateSource {
  readonly extractionId: string;
  /** Index of the conversation turn the fact was taken from, when the extractor knows it. */
  readonly turnIndex: number | null;
}
