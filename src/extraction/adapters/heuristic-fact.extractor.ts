import { Injectable } from '@nestjs/common';
import { FactExtractor } from '../application/ports.js';
import type { ConversationTurn, ExtractedFact } from '../domain/conversation.js';

const FIRST_PERSON = /\b(i|i['’]m|i['’]ve|i['’]d|my|mine|me)\b/iu;
const EMPHASIS = /\b(always|never|allergic|must|important|cannot|can['’]t)\b/iu;

/**
 * Deterministic extractor used when no LLM is configured, and in tests: every first-person
 * statement the user makes (not questions) becomes one fact, importance 0.8 when it carries an
 * emphatic word ("always", "allergic", ...) and 0.5 otherwise. Crude by design; the LLM adapter
 * is the real one.
 */
@Injectable()
export class HeuristicFactExtractor extends FactExtractor {
  extract(turns: readonly ConversationTurn[]): Promise<ExtractedFact[]> {
    const facts: ExtractedFact[] = [];
    turns.forEach((turn, turnIndex) => {
      if (turn.role !== 'user') return;
      for (const sentence of sentences(turn.content)) {
        if (sentence.endsWith('?') || !FIRST_PERSON.test(sentence)) continue;
        facts.push({
          content: sentence.replace(/[.!]+$/u, ''),
          importance: EMPHASIS.test(sentence) ? 0.8 : 0.5,
          turnIndex,
        });
      }
    });
    return Promise.resolve(facts);
  }
}

function sentences(text: string): string[] {
  return (text.match(/[^.!?\n]+[.!?]*/gu) ?? []).map((s) => s.trim()).filter((s) => s.length > 0);
}
