import type { MemoryEvent } from '../domain/memory-events.js';
import { Memory } from '../domain/memory.js';
import { MemoryContent, type MemoryId, type TenantId } from '../domain/value-objects.js';
import { FixedClock, newMemory, SequentialIds } from '../testing/fixtures.js';
import { LedgerAudit, type StoredMemory } from './ports.js';
import { VerifyLedger } from './verify-ledger.js';

/** Serves stored memories in id order, the way the Postgres adapter pages them. */
class ListAudit extends LedgerAudit {
  readonly calls: (MemoryId | null)[] = [];

  constructor(private readonly stored: StoredMemory[]) {
    super();
  }

  page(after: MemoryId | null, limit: number): Promise<StoredMemory[]> {
    this.calls.push(after);
    const sorted = [...this.stored].sort((a, b) => a.projection.id.localeCompare(b.projection.id));
    const start = after === null ? 0 : sorted.findIndex((s) => s.projection.id > after);
    return Promise.resolve(start < 0 ? [] : sorted.slice(start, start + limit));
  }
}

describe('VerifyLedger', () => {
  const ids = new SequentialIds();
  const clock = new FixedClock();
  const stamp = () => ({ occurredAt: clock.now(), nextEventId: () => ids.next() });

  /** A memory saved consistently: its projection is what its events rebuild. */
  function consistent(): StoredMemory {
    const memory = Memory.add(newMemory(ids), stamp());
    const events: MemoryEvent[] = [...memory.uncommittedEvents];
    return { projection: memory.snapshot, events };
  }

  it('reports a consistent ledger, across several pages', async () => {
    const stored = [consistent(), consistent(), consistent()];
    const audit = new ListAudit(stored);

    const result = await new VerifyLedger(audit).execute(2);

    expect(result).toEqual({ checked: 3, events: 3, drifts: [] });
    expect(audit.calls).toEqual([null, stored[1]?.projection.id]);
  });

  it('names a memory whose projection was edited, with the fields that differ', async () => {
    const good = consistent();
    const bad = consistent();
    const tampered: StoredMemory = {
      ...bad,
      projection: { ...bad.projection, content: MemoryContent('Prefers coffee'), version: 7 },
    };

    const result = await new VerifyLedger(new ListAudit([good, tampered])).execute();

    expect(result.drifts).toEqual([
      {
        memoryId: bad.projection.id,
        tenantId: bad.projection.tenantId,
        kind: 'fields',
        fields: ['content', 'version'],
      },
    ]);
  });

  it('flags a projection row with no events', async () => {
    const orphan = { ...consistent(), events: [] };

    const result = await new VerifyLedger(new ListAudit([orphan])).execute();

    expect(result.drifts).toEqual([
      { memoryId: orphan.projection.id, tenantId: orphan.projection.tenantId, kind: 'no_events' },
    ]);
  });

  it('flags a stream that does not replay instead of stopping', async () => {
    const memory = Memory.add(newMemory(ids), stamp());
    const [added] = memory.uncommittedEvents;
    if (added === undefined) throw new Error('expected an event');
    const broken: StoredMemory = {
      projection: memory.snapshot,
      events: [added, { ...added, eventId: ids.next(), tenantId: 'tenant-z' as TenantId }],
    };

    const result = await new VerifyLedger(new ListAudit([broken, consistent()])).execute();

    expect(result.checked).toBe(2);
    expect(result.drifts).toEqual([
      expect.objectContaining({ memoryId: memory.snapshot.id, kind: 'invalid_stream' }),
    ]);
  });

  it('reports an empty ledger as consistent', async () => {
    const result = await new VerifyLedger(new ListAudit([])).execute();
    expect(result).toEqual({ checked: 0, events: 0, drifts: [] });
  });
});
