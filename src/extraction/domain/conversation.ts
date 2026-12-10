export type Speaker = 'user' | 'assistant';

export interface ConversationTurn {
  readonly role: Speaker;
  readonly content: string;
  /** When the turn was said, if the caller knows; facts taken from it carry this time. */
  readonly occurredAt?: Date | undefined;
}

/**
 * When a fact from `turnIndex` was said: that turn's time. When the extractor cannot tell the
 * turn, the latest time in the conversation, as the fact was said by then at the latest.
 * `undefined` when there is no such time, so the fact counts as said when it is written.
 */
export function statedAtOf(
  turns: readonly ConversationTurn[],
  turnIndex: number | null,
): Date | undefined {
  if (turnIndex !== null) return turns[turnIndex]?.occurredAt;
  const times = turns.flatMap((t) => (t.occurredAt === undefined ? [] : [t.occurredAt.getTime()]));
  return times.length === 0 ? undefined : new Date(Math.max(...times));
}

/** A fact an extractor found, as plain values; the policy turns it into a candidate. */
export interface ExtractedFact {
  readonly content: string;
  readonly importance: number;
  /** Index of the turn the fact came from, or `null` when the extractor cannot tell. */
  readonly turnIndex: number | null;
}
