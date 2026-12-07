import { Logger } from '@nestjs/common';
import { AiBudgetExceededError, AiService } from '@nestjs/ai';
import { z } from 'zod';
import type { LlmBudget } from '../../budget/application/llm-budget.js';
import { CONTENT_MAX_LENGTH } from '../../memories/domain/value-objects.js';
import { FactExtractor } from '../application/ports.js';
import type { ConversationTurn, ExtractedFact } from '../domain/conversation.js';

/** What the model must answer; `@nestjs/ai` sends its JSON Schema and validates the reply. */
export const extractionSchema = z.object({
  facts: z.array(
    z.object({
      content: z.string().min(1).max(CONTENT_MAX_LENGTH),
      importance: z.number().min(0).max(1),
      turnIndex: z.number().int().min(0).nullable(),
    }),
  ),
});

export const EXTRACTION_INSTRUCTIONS = `You extract durable facts about the user from a conversation, for a long-term memory.
Return each fact as one short, self-contained statement in the third person ("Prefers metric units").
Only facts about the user: preferences, biography, plans, constraints, relationships. Skip small talk,
questions, and anything the assistant said unless the user confirmed it.
importance: 0 to 1, where 1 is critical to remember (an allergy, a hard constraint) and 0.2 is trivia.
turnIndex: the [index] of the turn the fact comes from.
Return an empty list when there is nothing worth remembering.`;

export interface AiFactExtractorOptions {
  /** Caps what each call may cost at what is left of the month. */
  readonly budget?: LlmBudget;
  /** Extracts instead of the model once the monthly budget is spent. */
  readonly fallback?: FactExtractor;
}

/**
 * Extraction through a language model registered with `@nestjs/ai` (contract C4 base URL). With a
 * budget, each call gets what is left of the month as its `@nestjs/ai` budget; a call that would
 * go over it is never sent, and the fallback extractor answers instead.
 */
export class AiFactExtractor extends FactExtractor {
  private readonly logger = new Logger(AiFactExtractor.name);

  constructor(
    private readonly ai: AiService,
    private readonly options: AiFactExtractorOptions = {},
  ) {
    super();
  }

  async extract(turns: readonly ConversationTurn[]): Promise<ExtractedFact[]> {
    if (turns.length === 0) return [];
    const remaining = await this.options.budget?.remainingUsd();
    try {
      return await this.callModel(turns, remaining);
    } catch (error) {
      if (error instanceof AiBudgetExceededError && this.options.fallback !== undefined) {
        this.logger.warn('Monthly model budget spent: extracting with the fallback extractor');
        return this.options.fallback.extract(turns);
      }
      throw error;
    }
  }

  private async callModel(
    turns: readonly ConversationTurn[],
    remainingUsd: number | undefined,
  ): Promise<ExtractedFact[]> {
    const { object } = await this.ai.generateObject({
      instructions: EXTRACTION_INSTRUCTIONS,
      prompt: turns.map((t, i) => `[${i}] ${t.role}: ${t.content}`).join('\n'),
      schema: extractionSchema,
      schemaName: 'extracted_facts',
      temperature: 0,
      ...(remainingUsd === undefined ? {} : { budget: { maxCost: remainingUsd } }),
    });
    return object.facts.map((f) => ({
      ...f,
      turnIndex: f.turnIndex !== null && f.turnIndex < turns.length ? f.turnIndex : null,
    }));
  }
}
