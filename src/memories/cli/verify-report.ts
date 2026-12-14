import type { LedgerVerification, MemoryDrift } from '../application/verify-ledger.js';

/** Exit codes of `pnpm ledger:verify`. */
export const VERIFY_EXIT = { consistent: 0, drift: 1, error: 2 } as const;

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function describe(drift: MemoryDrift): string {
  switch (drift.kind) {
    case 'no_events':
      return 'projection row has no ledger events';
    case 'invalid_stream':
      return `ledger stream does not replay: ${drift.detail}`;
    case 'fields':
      return `projection differs from replay in ${drift.fields.join(', ')}`;
  }
}

/**
 * The verifier's terminal report: one line per drifted memory (id, tenant, what differs), then a
 * summary, and the exit code that goes with it.
 */
export function verifyReport(result: LedgerVerification): { lines: string[]; exitCode: number } {
  const lines = result.drifts.map(
    (drift) => `DRIFT ${drift.memoryId} tenant=${drift.tenantId}: ${describe(drift)}`,
  );
  const summary = `${count(result.checked, 'memory', 'memories')}, ${count(result.events, 'event', 'events')} replayed`;
  if (result.drifts.length === 0) {
    return {
      lines: [`OK ${summary}; every projection matches its ledger`],
      exitCode: VERIFY_EXIT.consistent,
    };
  }
  const drifted = count(result.drifts.length, 'projection', 'projections');
  lines.push(`FAIL ${summary}; ${drifted} drifted from the ledger`);
  return { lines, exitCode: VERIFY_EXIT.drift };
}
