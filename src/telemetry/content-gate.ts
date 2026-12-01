import type { Telemetry } from 'ai';

/**
 * Wraps an AI SDK telemetry integration so every lifecycle event reaches it with input and output
 * recording turned off. `@nestjs/ai` does not pass per-call telemetry options, so this is where
 * "prompts and completions are not recorded by default" is enforced.
 */
export function withoutContent(integration: Telemetry): Telemetry {
  return new Proxy(integration, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) =>
        (value as (...a: unknown[]) => unknown).apply(target, args.map(redact));
    },
  });
}

function redact(arg: unknown): unknown {
  if (
    typeof arg === 'object' &&
    arg !== null &&
    ('recordInputs' in arg || 'recordOutputs' in arg)
  ) {
    return { ...arg, recordInputs: false, recordOutputs: false };
  }
  return arg;
}
