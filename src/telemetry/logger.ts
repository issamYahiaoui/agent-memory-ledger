import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { logs, SeverityNumber, trace } from '@opentelemetry/api';

const severity: Record<LogLevel, SeverityNumber> = {
  verbose: SeverityNumber.TRACE,
  debug: SeverityNumber.DEBUG,
  log: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
  fatal: SeverityNumber.FATAL,
};

type JsonOptions = Parameters<ConsoleLogger['getJsonLogObject']>[1];

/**
 * Nest's JSON console logger with the active trace and span ids on every line. Each line is also
 * sent as an OpenTelemetry log record (a no-op until the SDK is started), so Grafana links logs
 * to traces.
 */
export class JsonLogger extends ConsoleLogger {
  private readonly otel = logs.getLogger('agent-memory-ledger');

  constructor() {
    super({ json: true });
  }

  protected override getJsonLogObject(
    message: unknown,
    options: JsonOptions,
  ): ReturnType<ConsoleLogger['getJsonLogObject']> {
    const span = trace.getActiveSpan()?.spanContext();
    const record = {
      ...super.getJsonLogObject(message, options),
      ...(span === undefined ? {} : { trace_id: span.traceId, span_id: span.spanId }),
    };
    this.otel.emit({
      severityNumber: severity[options.logLevel],
      severityText: options.logLevel.toUpperCase(),
      body: typeof message === 'string' ? message : JSON.stringify(message),
      attributes: { 'code.namespace': options.context },
    });
    return record;
  }
}
