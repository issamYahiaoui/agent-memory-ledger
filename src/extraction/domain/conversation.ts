export type Speaker = 'user' | 'assistant';

export interface ConversationTurn {
  readonly role: Speaker;
  readonly content: string;
}

/** A fact an extractor found, as plain values; the policy turns it into a candidate. */
export interface ExtractedFact {
  readonly content: string;
  readonly importance: number;
  /** Index of the turn the fact came from, or `null` when the extractor cannot tell. */
  readonly turnIndex: number | null;
}
