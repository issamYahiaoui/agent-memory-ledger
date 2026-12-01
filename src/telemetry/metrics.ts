import { metrics, SpanStatusCode, trace } from '@opentelemetry/api';
import type { AiEmbeddingUsageEvent, AiUsageEvent } from '@nestjs/ai';

/**
 * Metric and span helpers on the OpenTelemetry API: no-ops until the SDK is started. Names follow
 * the GenAI semantic conventions v0.1.0 where one exists (ADR 0009); `ledger.*` names are ours.
 */
const meter = metrics.getMeter('agent-memory-ledger');
const tracer = trace.getTracer('agent-memory-ledger');

const inputTokens = meter.createCounter('gen_ai.client.inference.usage.input_tokens', {
  unit: '{token}',
  description: 'Input tokens used by inference calls',
});
const outputTokens = meter.createCounter('gen_ai.client.inference.usage.output_tokens', {
  unit: '{token}',
  description: 'Output tokens used by inference calls',
});
const cost = meter.createCounter('ledger.llm.cost', {
  unit: 'USD',
  description: 'Cost of LLM and embedding calls, from the configured prices',
});
const decisions = meter.createCounter('ledger.policy.decisions', {
  unit: '{decision}',
  description: 'Write-policy decisions by kind',
});
const toolDuration = meter.createHistogram('gen_ai.execute_tool.duration', {
  unit: 's',
  description: 'Duration of MCP tool executions',
});

export function recordLlmUsage(event: AiUsageEvent): void {
  const attributes = {
    'gen_ai.operation.name': 'chat',
    'gen_ai.provider.name': event.model.provider,
    'gen_ai.request.model': event.model.modelId,
  };
  inputTokens.add(event.usage.inputTokens, attributes);
  outputTokens.add(event.usage.outputTokens, attributes);
  if (event.cost !== undefined) cost.add(event.cost, attributes);
}

export function recordEmbeddingUsage(event: AiEmbeddingUsageEvent): void {
  const attributes = {
    'gen_ai.operation.name': 'embeddings',
    'gen_ai.provider.name': event.model.provider,
    'gen_ai.request.model': event.model.modelId,
  };
  inputTokens.add(event.usage.tokens, attributes);
  if (event.cost !== undefined) cost.add(event.cost, attributes);
}

export function recordDecision(kind: string): void {
  decisions.add(1, { 'ledger.decision.kind': kind });
}

/**
 * Runs an MCP tool inside an `execute_tool {name}` span (GenAI conventions) and records its
 * duration with `error.type` on failure, which gives the tool error rate. `@nestjs/mcp` emits no
 * spans of its own, so this is the one span the service writes by hand.
 */
export async function traceTool<T>(name: string, run: () => Promise<T>): Promise<T> {
  const started = performance.now();
  return tracer.startActiveSpan(
    `execute_tool ${name}`,
    {
      attributes: {
        'gen_ai.operation.name': 'execute_tool',
        'gen_ai.tool.name': name,
        'gen_ai.tool.type': 'function',
        'mcp.method.name': 'tools/call',
      },
    },
    async (span) => {
      let errorType: string | undefined;
      try {
        return await run();
      } catch (error) {
        errorType = error instanceof Error ? error.name : 'unknown';
        span.recordException(error instanceof Error ? error : String(error));
        span.setStatus({ code: SpanStatusCode.ERROR, message: String(error) });
        span.setAttribute('error.type', errorType);
        throw error;
      } finally {
        toolDuration.record((performance.now() - started) / 1000, {
          'gen_ai.tool.name': name,
          ...(errorType === undefined ? {} : { 'error.type': errorType }),
        });
        span.end();
      }
    },
  );
}
