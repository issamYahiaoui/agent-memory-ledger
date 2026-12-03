import { SubjectPicker } from '@/components/subject-picker';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { connection } from 'next/server';
import { ledger, param } from '@/lib/ledger';

export const metadata = { title: 'Memories · Ledger' };

/** Memories per subject, every status, with the ledger events behind each one. */
export default async function MemoriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Every view reads live data from the API at request time.
  await connection();
  const client = ledger();
  const subjects = await client.subjects();
  const selected = param((await searchParams).subject) ?? subjects[0]?.subjectId;
  const memories =
    selected === undefined ? [] : await client.listMemories(selected, { includeInactive: true });
  const events = await Promise.all(memories.map((m) => client.memoryEvents(m.id)));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside>
        <h2 className="mb-2 text-sm font-medium">Subjects</h2>
        <SubjectPicker subjects={subjects} selected={selected} basePath="/memories" />
      </aside>
      <section className="space-y-4">
        <h1 className="text-3xl">Memories {selected === undefined ? '' : `about ${selected}`}</h1>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {memories.filter((m) => m.status === 'active').length} active of {memories.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Content</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Importance</TableHead>
                  <TableHead>Last event</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {memories.map((m, i) => {
                  const last = events[i]?.at(-1);
                  const reason = (last?.data['provenance'] as { reason?: string } | undefined)
                    ?.reason;
                  return (
                    <TableRow
                      key={m.id}
                      className={m.status === 'active' ? '' : 'text-muted-foreground'}
                    >
                      <TableCell className="max-w-md whitespace-normal">
                        {m.content || <em className="text-muted-foreground">forgotten</em>}
                        {m.contradicts.length > 0 && (
                          <Badge variant="outline" className="ml-2">
                            contradicts {m.contradicts.length}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`state ${{ active: 'ok', superseded: 'warn', forgotten: 'fail' }[m.status]}`}
                        >
                          {m.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {m.importance.toFixed(2)}
                      </TableCell>
                      <TableCell className="max-w-xs whitespace-normal text-xs text-muted-foreground">
                        <span className="font-mono">{last?.type}</span>
                        {reason !== undefined && <span>: {reason}</span>}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {new Date(m.updatedAt).toISOString().slice(0, 16).replace('T', ' ')}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
