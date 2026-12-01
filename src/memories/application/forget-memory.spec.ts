import { HmacForgetConfirmation } from '../adapters/hmac-forget.confirmation.js';
import { InMemoryMemoryRepository } from '../adapters/in-memory-memory.repository.js';
import { Memory } from '../domain/memory.js';
import { Importance, MemoryContent, Provenance } from '../domain/value-objects.js';
import { FixedClock, newMemory, SequentialIds, stamp } from '../testing/fixtures.js';
import { ForgetMemory } from './forget-memory.js';
import { InvalidConfirmationError, MemoryNotFoundError } from './ports.js';

describe('ForgetMemory', () => {
  const setup = async () => {
    const ids = new SequentialIds();
    const repo = new InMemoryMemoryRepository();
    const memory = Memory.add(newMemory(ids), stamp(ids));
    await repo.save(memory);
    const forget = new ForgetMemory(
      repo,
      new HmacForgetConfirmation(Buffer.alloc(32, 9)),
      new FixedClock(),
      ids,
    );
    const base = { tenantId: 'tenant-a', memoryId: memory.snapshot.id, reason: 'user asked' };
    return { ids, repo, memory, forget, base };
  };

  it('previews first, without changing anything', async () => {
    const { repo, memory, forget, base } = await setup();
    const preview = await forget.execute(base);
    expect(preview.status).toBe('confirmation_required');
    expect(preview.memory.content).toBe('Prefers green tea');
    const stored = await repo.findById(memory.snapshot.tenantId, memory.snapshot.id);
    expect(stored?.snapshot.status).toBe('active');
  });

  it('forgets with the preview token and records the reason', async () => {
    const { repo, memory, forget, base } = await setup();
    const preview = await forget.execute(base);
    if (preview.status !== 'confirmation_required') throw new Error('expected a preview');
    const done = await forget.execute({ ...base, confirmationToken: preview.confirmationToken });
    expect(done).toMatchObject({
      status: 'forgotten',
      memory: { status: 'forgotten', content: '' },
    });
    const events = await repo.history(memory.snapshot.tenantId, memory.snapshot.id);
    expect(events.at(-1)).toMatchObject({
      type: 'MemoryForgotten',
      data: { provenance: { actor: 'api', reason: 'user asked' } },
    });
  });

  it('refuses a token once the memory changed after the preview', async () => {
    const { ids, repo, memory, forget, base } = await setup();
    const preview = await forget.execute(base);
    if (preview.status !== 'confirmation_required') throw new Error('expected a preview');
    const loaded = await repo.findById(memory.snapshot.tenantId, memory.snapshot.id);
    loaded?.update(
      MemoryContent('Prefers black tea'),
      Importance(0.5),
      Provenance('api', 'corrected'),
      stamp(ids),
    );
    if (loaded) await repo.save(loaded);
    await expect(
      forget.execute({ ...base, confirmationToken: preview.confirmationToken }),
    ).rejects.toThrow(InvalidConfirmationError);
  });

  it('refuses a made-up token and reports unknown or foreign memories as not found', async () => {
    const { forget, base } = await setup();
    await expect(forget.execute({ ...base, confirmationToken: '1.abc' })).rejects.toThrow(
      InvalidConfirmationError,
    );
    await expect(forget.execute({ ...base, tenantId: 'tenant-b' })).rejects.toThrow(
      MemoryNotFoundError,
    );
  });
});
