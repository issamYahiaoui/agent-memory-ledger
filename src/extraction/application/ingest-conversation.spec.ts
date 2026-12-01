import { HeuristicFactExtractor } from '../adapters/heuristic-fact.extractor.js';
import { policyHarness } from '../../policy/testing/policy-harness.js';
import { IngestConversation } from './ingest-conversation.js';

describe('IngestConversation', () => {
  it('runs every extracted fact through the policy, in order, under one extraction id', async () => {
    const h = policyHarness();
    const ingest = new IngestConversation(new HeuristicFactExtractor(), h.policy, h.ids);

    const result = await ingest.execute({
      tenantId: 'tenant-a',
      subjectId: 'user-1',
      turns: [
        { role: 'user', content: 'I like green tea. I like green tea.' },
        { role: 'user', content: "I don't like green tea anymore." },
      ],
    });

    expect(result.decisions.map((d) => d.kind)).toEqual(['add', 'reject', 'contradiction']);
    expect(new Set(result.decisions.map((d) => d.inputs.source.extractionId))).toEqual(
      new Set([result.extractionId]),
    );
    expect(result.decisions.map((d) => d.inputs.source.turnIndex)).toEqual([0, 0, 1]);
  });
});
