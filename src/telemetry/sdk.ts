import { OpenTelemetry } from '@ai-sdk/otel';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { registerTelemetry } from 'ai';
import { withoutContent } from './content-gate.js';

/**
 * Traces, metrics and logs over OTLP (endpoint and protocol from the standard OTEL_* variables).
 * HTTP, Express and pg spans come from their instrumentations; LLM and embedding spans in the
 * GenAI conventions (`chat {model}`, `embeddings {model}`) come from the AI SDK's own
 * OpenTelemetry integration. Prompts and completions are not recorded unless
 * OTEL_RECORD_CONTENT=true.
 */
export function startTelemetry(): void {
  const sdk = new NodeSDK({
    serviceName: process.env['OTEL_SERVICE_NAME'] ?? 'agent-memory-ledger',
    traceExporter: new OTLPTraceExporter(),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(),
        exportIntervalMillis: 10_000,
      }),
    ],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })],
    instrumentations: [
      new HttpInstrumentation({ ignoreIncomingRequestHook: (req) => req.url === '/health' }),
      new ExpressInstrumentation(),
      new PgInstrumentation(),
    ],
  });
  sdk.start();

  const integration = new OpenTelemetry();
  registerTelemetry(
    process.env['OTEL_RECORD_CONTENT'] === 'true' ? integration : withoutContent(integration),
  );

  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    void sdk.shutdown();
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  // Scripts (the eval) end by draining the event loop: flush what they emitted first.
  process.once('beforeExit', stop);
}
