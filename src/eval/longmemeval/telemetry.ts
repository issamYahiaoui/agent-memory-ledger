import type { EvalSummary } from './run-eval.js';

/**
 * Emits the eval summary as `gen_ai.evaluation.result` events (OpenTelemetry GenAI conventions,
 * contract C5) when telemetry is on; a no-op otherwise. Filled in by the observability wiring.
 */
export async function emitEvaluationResults(summary: EvalSummary, commit: string): Promise<void> {
  await Promise.resolve([summary, commit]);
}
