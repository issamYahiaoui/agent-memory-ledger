# 0009. OpenTelemetry with the GenAI conventions pinned to v0.1.0

- Status: accepted
- Date: 2026-12-01

## Context

Standards 4.7: traces, metrics and JSON logs over OTLP, GenAI semantic conventions, telemetry off
by default, prompts and completions not recorded by default, and no hand-written span that an
SDK already produces. The GenAI conventions now live in
`open-telemetry/semantic-conventions-genai`, which is still experimental and changes names
between releases.

## Decision

- **Pinned version:** GenAI semantic conventions **v0.1.0** of
  `open-telemetry/semantic-conventions-genai`. Every `gen_ai.*` name in this repo is taken from
  that tag: `gen_ai.client.inference.usage.input_tokens` / `output_tokens`,
  `gen_ai.execute_tool.duration`, the `execute_tool {gen_ai.tool.name}` span, and the
  `gen_ai.evaluation.result` event with `gen_ai.evaluation.name` and
  `gen_ai.evaluation.score.value`.
- **SDK-produced telemetry first.** The OpenTelemetry Node SDK with the HTTP, Express and pg
  instrumentations gives one trace per request with its SQL. LLM and embedding spans and the
  `gen_ai.client.inference.duration` metric come from the AI SDK's own integration
  (`@ai-sdk/otel`, registered with `registerTelemetry`). Token and cost metrics come from
  `@nestjs/ai`'s usage hooks.
- **Hand-written, because nothing emits them:** the `execute_tool {name}` span and duration
  metric around MCP tool calls (`@nestjs/mcp` has no OpenTelemetry output), and
  `ledger.policy.decisions`, the counter behind the "share of each write decision" number.
- **Off unless asked.** `dist/telemetry/instrument.js` is preloaded with `--import` and does
  nothing unless `OTEL_EXPORTER_OTLP_ENDPOINT` is set; `make obs` sets it and starts the
  `grafana/otel-lgtm` service of the compose `obs` profile, with `ops/grafana/ledger.json`
  provisioned.
- **No content by default.** `@nestjs/ai` cannot pass per-call telemetry options, so the AI SDK
  integration is wrapped to turn `recordInputs` and `recordOutputs` off on every event, unless
  `OTEL_RECORD_CONTENT=true`. API keys and confirmation tokens are never span attributes.
- **Logs:** Nest's JSON console logger with `trace_id` and `span_id`, mirrored as OTLP log
  records so Grafana links a log line to its trace.

## Consequences

Moving to a later GenAI conventions release is a deliberate change: rename the metrics, the
dashboard queries and this ADR together. The dashboard's PromQL matches both suffixed and
unsuffixed metric names, because the OTLP-to-Prometheus name translation differs between
Prometheus versions.
