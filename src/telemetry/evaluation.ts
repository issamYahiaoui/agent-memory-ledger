import { logs } from '@opentelemetry/api';

export interface EvaluationScore {
  readonly name: string;
  readonly value: number;
  readonly explanation?: string;
}

/**
 * Emits scores as `gen_ai.evaluation.result` events (GenAI conventions v0.1.0) with the git
 * commit, so Grafana shows quality over time next to latency and cost. A no-op without the SDK.
 */
export function emitEvaluationResults(scores: readonly EvaluationScore[], commit: string): void {
  const logger = logs.getLogger('agent-memory-ledger-eval');
  for (const score of scores) {
    logger.emit({
      eventName: 'gen_ai.evaluation.result',
      body: `${score.name}=${score.value.toFixed(4)}`,
      attributes: {
        'gen_ai.evaluation.name': score.name,
        'gen_ai.evaluation.score.value': score.value,
        ...(score.explanation === undefined
          ? {}
          : { 'gen_ai.evaluation.explanation': score.explanation }),
        'vcs.ref.head.revision': commit,
      },
    });
  }
}
