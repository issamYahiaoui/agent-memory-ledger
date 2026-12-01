import type { Telemetry } from 'ai';
import { withoutContent } from './content-gate.js';

describe('withoutContent', () => {
  it('turns off input and output recording on every event and keeps the rest', () => {
    const seen: unknown[] = [];
    const integration = {
      onStart: (event: unknown) => {
        seen.push(event);
      },
      name: 'otel',
    } as unknown as Telemetry;
    const gated = withoutContent(integration) as unknown as {
      onStart: (e: unknown) => void;
      name: string;
    };
    gated.onStart({ recordInputs: true, recordOutputs: true, modelId: 'm' });
    gated.onStart({ other: 1 });
    expect(seen).toEqual([
      { recordInputs: false, recordOutputs: false, modelId: 'm' },
      { other: 1 },
    ]);
    expect(gated.name).toBe('otel');
  });
});
