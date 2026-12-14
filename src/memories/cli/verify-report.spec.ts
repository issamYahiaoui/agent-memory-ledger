import { MemoryId, TenantId } from '../domain/value-objects.js';
import { VERIFY_EXIT, verifyReport } from './verify-report.js';

describe('verifyReport', () => {
  const memoryId = MemoryId('00000000-0000-4000-8000-000000000001');
  const tenantId = TenantId('acme');

  it('exits 0 with one summary line when nothing drifted', () => {
    expect(verifyReport({ checked: 4, events: 9, drifts: [] })).toEqual({
      lines: ['OK 4 memories, 9 events replayed; every projection matches its ledger'],
      exitCode: VERIFY_EXIT.consistent,
    });
  });

  it('counts a single drift in the singular', () => {
    const report = verifyReport({
      checked: 1,
      events: 1,
      drifts: [{ memoryId, tenantId, kind: 'no_events' }],
    });
    expect(report.lines.at(-1)).toBe(
      'FAIL 1 memory, 1 event replayed; 1 projection drifted from the ledger',
    );
  });

  it('exits non-zero and lists each drifted memory id', () => {
    const report = verifyReport({
      checked: 3,
      events: 5,
      drifts: [
        { memoryId, tenantId, kind: 'fields', fields: ['content', 'status'] },
        { memoryId, tenantId, kind: 'no_events' },
        { memoryId, tenantId, kind: 'invalid_stream', detail: 'bad sequence' },
      ],
    });

    expect(report.exitCode).toBe(VERIFY_EXIT.drift);
    expect(report.lines).toEqual([
      `DRIFT ${memoryId} tenant=acme: projection differs from replay in content, status`,
      `DRIFT ${memoryId} tenant=acme: projection row has no ledger events`,
      `DRIFT ${memoryId} tenant=acme: ledger stream does not replay: bad sequence`,
      'FAIL 3 memories, 5 events replayed; 3 projections drifted from the ledger',
    ]);
  });
});
