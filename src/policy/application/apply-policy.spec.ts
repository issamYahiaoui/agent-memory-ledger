import { Memory } from '../../memories/domain/memory.js';
import { CONTENT_MAX_LENGTH, TenantId } from '../../memories/domain/value-objects.js';
import { FixedFactMerger } from '../testing/fixed-fact.merger.js';
import { policyHarness } from '../testing/policy-harness.js';

describe('ApplyPolicy', () => {
  let h: ReturnType<typeof policyHarness>;

  beforeEach(() => {
    h = policyHarness();
  });

  const active = () =>
    h.memories.list({ tenantId: h.tenantId, subjectId: h.subjectId, statuses: ['active'] });
  const all = () =>
    h.memories.list({
      tenantId: h.tenantId,
      subjectId: h.subjectId,
      statuses: ['active', 'superseded', 'forgotten'],
    });

  it('add: stores the candidate and links its event to the decision', async () => {
    const decision = await h.offer('Prefers green tea');

    expect(decision).toMatchObject({ kind: 'add', targetMemoryId: null });
    expect(decision.affectedMemoryIds).toHaveLength(1);
    const [id] = decision.affectedMemoryIds;
    const [added] = await h.memories.history(h.tenantId, id!);
    expect(added?.data.provenance).toEqual({
      actor: 'policy',
      reason: decision.reason,
      decisionId: decision.decisionId,
    });
  });

  it('reject (duplicate): stores nothing and records the decision with what it compared', async () => {
    const first = await h.offer('Prefers green tea');
    const decision = await h.offer('prefers green tea');

    expect(decision).toMatchObject({
      kind: 'reject',
      targetMemoryId: first.affectedMemoryIds[0],
      affectedMemoryIds: [],
    });
    expect(decision.inputs.comparisons).toEqual([
      expect.objectContaining({ relation: 'duplicate', similarity: 1 }),
    ]);
    expect(await active()).toHaveLength(1);
  });

  it('reject (importance): stores nothing', async () => {
    const decision = await h.offer('Mentioned the weather', 0.05);
    expect(decision).toMatchObject({ kind: 'reject', targetMemoryId: null });
    expect(await all()).toHaveLength(0);
  });

  it('update: rewrites the refined memory in place', async () => {
    const first = await h.offer('Prefers green tea');
    const decision = await h.offer('Prefers green tea in the morning', 0.7);

    expect(decision).toMatchObject({ kind: 'update', affectedMemoryIds: first.affectedMemoryIds });
    expect(await active()).toEqual([
      expect.objectContaining({
        content: 'Prefers green tea in the morning',
        importance: 0.7,
        version: 2,
      }),
    ]);
  });

  it('merge: keeps the candidate as a superseded memory absorbed by the target', async () => {
    const first = await h.offer('Has a dog named Rex', 0.6);
    const decision = await h.offer('The dog Rex is a beagle', 0.4);
    const [incoming, target] = decision.affectedMemoryIds;

    expect(decision.kind).toBe('merge');
    expect(target).toBe(first.affectedMemoryIds[0]);
    expect(await active()).toEqual([
      expect.objectContaining({ id: target, content: decision.merge?.content, importance: 0.6 }),
    ]);
    const absorbed = await h.memories.findById(h.tenantId, incoming!);
    expect(absorbed?.snapshot).toMatchObject({ status: 'superseded', supersededBy: target });
  });

  describe('merge statement', () => {
    it('joins the two statements by default and records the join in the ledger', async () => {
      await h.offer('Has a dog named Rex', 0.6);
      const decision = await h.offer('The dog Rex is a beagle', 0.4);

      const merge = { content: 'Has a dog named Rex; The dog Rex is a beagle', merger: 'join' };
      expect(decision.merge).toEqual(merge);
      expect(await active()).toEqual([expect.objectContaining({ content: merge.content })]);
      expect((await h.ledger.list(h.tenantId, h.subjectId)).at(-1)?.merge).toEqual(merge);
    });

    it('takes the statement a rewriting merger writes and records it in the ledger', async () => {
      const merger = new FixedFactMerger('Has a beagle named Rex', 'llm');
      h = policyHarness(merger);
      await h.offer('Has a dog named Rex', 0.6);
      const decision = await h.offer('The dog Rex is a beagle', 0.4);

      expect(merger.calls).toEqual([
        { stored: 'Has a dog named Rex', candidate: 'The dog Rex is a beagle' },
      ]);
      expect(decision).toMatchObject({
        kind: 'merge',
        merge: { content: 'Has a beagle named Rex', merger: 'llm' },
      });
      expect(await active()).toEqual([
        expect.objectContaining({ content: 'Has a beagle named Rex' }),
      ]);
      const [, target] = decision.affectedMemoryIds;
      const events = await h.memories.history(h.tenantId, target!);
      expect(events.at(-1)).toMatchObject({
        type: 'MemoryMerged',
        data: { content: 'Has a beagle named Rex' },
      });
    });

    it('adds the candidate when the merged statement is too long, and records why', async () => {
      const tooLong = 'x'.repeat(CONTENT_MAX_LENGTH + 1);
      h = policyHarness(new FixedFactMerger(tooLong));
      await h.offer('Has a dog named Rex', 0.6);
      const decision = await h.offer('The dog Rex is a beagle', 0.4);

      expect(decision.kind).toBe('add');
      expect(decision.reason).toMatch(/but the merge would be too long$/);
      expect(decision.merge).toEqual({ content: tooLong, merger: 'fixed' });
      expect(await active()).toHaveLength(2);
    });

    it('is not asked for any decision other than a merge', async () => {
      const merger = new FixedFactMerger('unused');
      h = policyHarness(merger);
      const added = await h.offer('Likes green tea');
      const contradiction = await h.offer('Hates green tea');

      expect(merger.calls).toEqual([]);
      expect([added.merge, contradiction.merge]).toEqual([null, null]);
    });
  });

  it('carries when the candidate was stated into the decision and the memories', async () => {
    const may1 = new Date('2023-05-01T09:00:00.000Z');
    const may2 = new Date('2023-05-02T09:00:00.000Z');
    const added = await h.offer('Prefers green tea', 0.5, h.tenantId, may2);
    expect(added.inputs.candidate.statedAt).toEqual(may2);
    expect(await active()).toEqual([expect.objectContaining({ statedAt: may2 })]);

    // An update takes the candidate's time.
    await h.offer('Prefers green tea in the morning', 0.5, h.tenantId, may1);
    expect(await active()).toEqual([expect.objectContaining({ statedAt: may1 })]);

    // A merge was said when the later of its two statements was.
    const dog = await h.offer('Has a dog named Rex', 0.6, h.tenantId, may2);
    const merged = await h.offer('The dog Rex is a beagle', 0.4, h.tenantId, may1);
    expect(merged.kind).toBe('merge');
    const target = await h.memories.findById(h.tenantId, dog.affectedMemoryIds[0]!);
    expect(target?.snapshot.statedAt).toEqual(may2);
  });

  it('contradiction: adds the candidate and marks both memories', async () => {
    const first = await h.offer('Likes green tea');
    const decision = await h.offer('Hates green tea');
    const [incoming, target] = decision.affectedMemoryIds;

    expect(decision).toMatchObject({
      kind: 'contradiction',
      targetMemoryId: first.affectedMemoryIds[0],
    });
    const byId = new Map((await active()).map((m) => [m.id, m]));
    expect(byId.get(incoming!)?.contradicts).toEqual([target]);
    expect(byId.get(target!)?.contradicts).toEqual([incoming]);
  });

  it('only compares with memories of the same tenant', async () => {
    await h.offer('Prefers green tea', 0.5, TenantId('tenant-b'));
    const decision = await h.offer('Prefers green tea');
    expect(decision.kind).toBe('add');
    expect(decision.inputs.comparisons).toEqual([]);
  });

  it('records every decision in order, rejections included', async () => {
    await h.offer('Prefers green tea');
    await h.offer('Prefers green tea');
    await h.offer('Hates green tea');
    const ledger = await h.ledger.list(h.tenantId, h.subjectId);
    expect(ledger.map((d) => d.kind)).toEqual(['add', 'reject', 'contradiction']);
  });

  it('replaying the ledger reproduces the current state of every memory', async () => {
    for (const fact of [
      'Prefers green tea',
      'Prefers green tea in the morning',
      'Has a dog named Rex',
      'The dog Rex is a beagle',
      'Likes jazz',
      'Hates jazz',
      'prefers green tea in the morning',
      'Lives in Oslo',
    ]) {
      await h.offer(fact);
    }

    const current = await all();
    const rebuilt = await Promise.all(
      current.map(
        async (m) => Memory.rehydrate(await h.memories.history(h.tenantId, m.id)).snapshot,
      ),
    );
    expect(rebuilt).toEqual(current);
    expect(current.filter((m) => m.status === 'active').map((m) => m.content)).toEqual(
      expect.arrayContaining([
        'Prefers green tea in the morning',
        'Has a dog named Rex; The dog Rex is a beagle',
        'Likes jazz',
        'Hates jazz',
        'Lives in Oslo',
      ]),
    );
    // Every memory event written by the policy points at a recorded decision.
    const decisionIds = new Set(
      (await h.ledger.list(h.tenantId, h.subjectId)).map((d) => d.decisionId),
    );
    for (const m of current) {
      for (const event of await h.memories.history(h.tenantId, m.id)) {
        expect(decisionIds.has(event.data.provenance.decisionId ?? '')).toBe(true);
      }
    }
  });
});
