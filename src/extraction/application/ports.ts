import type { ConversationTurn, ExtractedFact } from '../domain/conversation.js';

/** Turns a conversation into candidate facts about the user. Backed by an LLM or a fake. */
export abstract class FactExtractor {
  abstract extract(turns: readonly ConversationTurn[]): Promise<ExtractedFact[]>;
}
