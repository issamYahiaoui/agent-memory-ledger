import { FactMerger } from '../application/ports.js';
import type { MergeOutput } from '../domain/decision.js';
import { mergeContent } from '../domain/policy.js';

/**
 * Deterministic merger: the stored statement, then the candidate, joined by a semicolon. Needs no
 * model, so it is the default and the fallback once the monthly model budget is spent.
 */
export class JoinFactMerger extends FactMerger {
  merge(stored: string, candidate: string): Promise<MergeOutput> {
    return Promise.resolve({ content: mergeContent(stored, candidate), merger: 'join' });
  }
}
