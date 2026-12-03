import type { DecisionKind } from '@agent-memory-ledger/client';

/** A decision is told apart by its word and a shape, never by colour. */
const STATE: Record<DecisionKind, string> = {
  add: 'ok',
  update: 'ok',
  merge: 'warn',
  reject: '',
  contradiction: 'fail',
};

export function DecisionBadge({ kind }: { kind: DecisionKind }) {
  return <span className={`state ${STATE[kind]}`}>{kind}</span>;
}
