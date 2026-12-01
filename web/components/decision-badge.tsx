import type { DecisionKind } from '@agent-memory-ledger/client';
import { Badge } from '@/components/ui/badge';

const variant: Record<DecisionKind, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  add: 'default',
  update: 'secondary',
  merge: 'secondary',
  reject: 'outline',
  contradiction: 'destructive',
};

export function DecisionBadge({ kind }: { kind: DecisionKind }) {
  return <Badge variant={variant[kind]}>{kind}</Badge>;
}
