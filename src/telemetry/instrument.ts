// Preloaded with `node --import ./dist/telemetry/instrument.js`. Telemetry stays off (nothing is
// loaded) unless OTEL_EXPORTER_OTLP_ENDPOINT is set, which the compose `obs` profile does.
import { register } from 'node:module';

if (process.env['OTEL_EXPORTER_OTLP_ENDPOINT']) {
  // ESM loader hook so http, express and pg can be patched when the app imports them.
  register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);
  const { startTelemetry } = await import('./sdk.js');
  startTelemetry();
}
