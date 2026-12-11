import { Logger } from '@nestjs/common';
import { AiBudgetExceededError, AiService } from '@nestjs/ai';
import { z } from 'zod';
import type { LlmBudget } from '../../budget/application/llm-budget.js';
import { CONTENT_MAX_LENGTH } from '../../memories/domain/value-objects.js';
import { FactMerger } from '../application/ports.js';
import type { MergeOutput } from '../domain/decision.js';

/** What the model must answer; `@nestjs/ai` sends its JSON Schema and validates the reply. */
export const mergeSchema = z.object({
  statement: z.string().trim().min(1).max(CONTENT_MAX_LENGTH),
});

export const MERGE_INSTRUCTIONS = `You maintain a long-term memory of facts about a user.
You get a stored fact and a new fact about the same topic that adds to it.
Rewrite them as one short, self-contained statement in the third person that keeps every detail of
both and adds nothing else. If the two disagree, keep the new fact's value.
Answer with the statement only.`;

export interface AiFactMergerOptions {
  /** Caps what each call may cost at what is left of the month. */
  readonly budget?: LlmBudget;
  /** Merges instead of the model once the monthly budget is spent. */
  readonly fallback?: FactMerger;
}

/**
 * Merges through a language model registered with `@nestjs/ai` (contract C4 base URL). With a
 * budget, each call gets what is left of the month; a call that would go over it is never sent,
 * and the fallback merger answers instead, under its own name.
 */
export class AiFactMerger extends FactMerger {
  private readonly logger = new Logger(AiFactMerger.name);

  constructor(
    private readonly ai: AiService,
    private readonly options: AiFactMergerOptions = {},
  ) {
    super();
  }

  async merge(stored: string, candidate: string): Promise<MergeOutput> {
    const remaining = await this.options.budget?.remainingUsd();
    try {
      return await this.callModel(stored, candidate, remaining);
    } catch (error) {
      if (error instanceof AiBudgetExceededError && this.options.fallback !== undefined) {
        this.logger.warn('Monthly model budget spent: merging with the fallback merger');
        return this.options.fallback.merge(stored, candidate);
      }
      throw error;
    }
  }

  private async callModel(
    stored: string,
    candidate: string,
    remainingUsd: number | undefined,
  ): Promise<MergeOutput> {
    const { object } = await this.ai.generateObject({
      instructions: MERGE_INSTRUCTIONS,
      prompt: `Stored fact: ${stored}\nNew fact: ${candidate}`,
      schema: mergeSchema,
      schemaName: 'merged_fact',
      temperature: 0,
      label: 'merge',
      ...(remainingUsd === undefined ? {} : { budget: { maxCost: remainingUsd } }),
    });
    return { content: object.statement, merger: 'llm' };
  }
}
