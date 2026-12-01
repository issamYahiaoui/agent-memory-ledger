import { InMemoryMemoryRepository } from '../adapters/in-memory-memory.repository.js';
import { InvalidMemoryValueError } from '../domain/errors.js';
import { FixedClock, SequentialIds } from '../testing/fixtures.js';
import { AddMemory, GetMemory, GetMemoryHistory, ListMemories } from './memory-use-cases.js';
import { MemoryNotFoundError } from './ports.js';

describe('memory use cases', () => {
  let repo: InMemoryMemoryRepository;
  let addMemory: AddMemory;
  const command = {
    tenantId: 'tenant-a',
    subjectId: 'user-1',
    content: 'Allergic to peanuts',
    importance: 0.9,
    reason: 'stated in onboarding',
  };

  beforeEach(() => {
    repo = new InMemoryMemoryRepository();
    addMemory = new AddMemory(repo, new FixedClock(), new SequentialIds());
  });

  it('AddMemory records an api decision with the caller’s reason', async () => {
    const created = await addMemory.execute(command);

    expect(created).toMatchObject({ content: 'Allergic to peanuts', importance: 0.9, version: 1 });
    expect(created.id).toBe('00000000-0000-4000-8000-000000000001');
    expect(created.createdAt.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    const [event] = await new GetMemoryHistory(repo).execute('tenant-a', created.id);
    expect(event?.data).toMatchObject({
      provenance: { actor: 'api', reason: 'stated in onboarding' },
    });
  });

  it('AddMemory rejects invalid values before saving anything', async () => {
    await expect(addMemory.execute({ ...command, importance: 2 })).rejects.toBeInstanceOf(
      InvalidMemoryValueError,
    );
    await expect(addMemory.execute({ ...command, reason: ' ' })).rejects.toBeInstanceOf(
      InvalidMemoryValueError,
    );
    expect(await new ListMemories(repo).execute({ ...command, includeInactive: true })).toEqual([]);
  });

  it('GetMemory and GetMemoryHistory are scoped to the tenant', async () => {
    const created = await addMemory.execute(command);

    expect((await new GetMemory(repo).execute('tenant-a', created.id)).id).toBe(created.id);
    await expect(new GetMemory(repo).execute('tenant-b', created.id)).rejects.toBeInstanceOf(
      MemoryNotFoundError,
    );
    await expect(new GetMemoryHistory(repo).execute('tenant-b', created.id)).rejects.toBeInstanceOf(
      MemoryNotFoundError,
    );
  });

  it('ListMemories returns active memories unless asked for all', async () => {
    const created = await addMemory.execute(command);
    const list = new ListMemories(repo);

    expect(await list.execute({ ...command, includeInactive: false })).toEqual([created]);
  });
});
