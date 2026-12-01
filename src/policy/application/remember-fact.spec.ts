import { policyHarness } from '../testing/policy-harness.js';
import { RememberFact } from './remember-fact.js';

describe('RememberFact', () => {
  it('runs a stated fact through the write policy and records the decision', async () => {
    const h = policyHarness();
    const remember = new RememberFact(h.policy, h.ids);
    const base = { tenantId: 'tenant-a', subjectId: 'user-1', importance: 0.7 };

    const added = await remember.execute({ ...base, content: 'Prefers green tea' });
    const duplicate = await remember.execute({ ...base, content: 'prefers green tea' });

    expect(added.kind).toBe('add');
    expect(duplicate).toMatchObject({ kind: 'reject', targetMemoryId: added.affectedMemoryIds[0] });
    expect(duplicate.inputs.source.turnIndex).toBeNull();
    expect(await h.ledger.list(h.tenantId, h.subjectId)).toHaveLength(2);
  });

  it('validates the fact before the policy sees it', async () => {
    const h = policyHarness();
    const remember = new RememberFact(h.policy, h.ids);
    await expect(
      remember.execute({
        tenantId: 'tenant-a',
        subjectId: 'user-1',
        content: '  ',
        importance: 0.5,
      }),
    ).rejects.toThrow(/content/i);
  });
});
