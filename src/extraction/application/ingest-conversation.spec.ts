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

  it('dates each fact with the turn it came from', async () => {
    const h = policyHarness();
    const ingest = new IngestConversation(new HeuristicFactExtractor(), h.policy, h.ids);
    const may1 = new Date('2023-05-01T09:00:00.000Z');

    const result = await ingest.execute({
      tenantId: 'tenant-a',
      subjectId: 'user-1',
      turns: [
        { role: 'user', content: 'I live in Paris.', occurredAt: may1 },
        { role: 'user', content: 'I have a dog called Rex.' },
      ],
    });

    // The second turn has no time, so its fact counts as said when it is written.
    expect(result.decisions.map((d) => d.inputs.candidate.statedAt)).toEqual([may1, undefined]);
    const memories = await h.memories.list({
      tenantId: h.tenantId,
      subjectId: h.subjectId,
      statuses: ['active'],
    });
    const paris = memories.find((m) => m.content === 'I live in Paris');
    const rex = memories.find((m) => m.content === 'I have a dog called Rex');
    expect(paris?.statedAt).toEqual(may1);
    expect(rex?.statedAt).toEqual(rex?.createdAt);
  });
});
