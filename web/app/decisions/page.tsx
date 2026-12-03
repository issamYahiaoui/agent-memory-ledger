import { DecisionBadge } from '@/components/decision-badge';
import { SubjectPicker } from '@/components/subject-picker';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { connection } from 'next/server';
import { ledger, param } from '@/lib/ledger';

export const metadata = { title: 'Decision ledger · Ledger' };

/** Every write-policy decision about one subject as a timeline, newest first, with its inputs. */
export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Every view reads live data from the API at request time.
  await connection();
  const client = ledger();
  const subjects = await client.subjects();
  const selected = param((await searchParams).subject) ?? subjects[0]?.subjectId;
  const decisions = selected === undefined ? [] : (await client.decisions(selected)).reverse();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside>
        <h2 className="mb-2 text-sm font-medium">Subjects</h2>
        <SubjectPicker subjects={subjects} selected={selected} basePath="/decisions" />
      </aside>
      <section className="space-y-4">
        <h1 className="text-3xl">Decision ledger</h1>
        {decisions.length === 0 && (
          <p className="text-sm text-muted-foreground">No decisions recorded for this subject.</p>
        )}
        <ol className="relative space-y-4 border-l pl-6">
          {decisions.map((d) => (
            <li key={d.decisionId} className="relative">
              <span
                className="absolute -left-[29px] top-5 size-2.5 rounded-full bg-foreground"
                aria-hidden
              />
              <Card>
                <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                  <DecisionBadge kind={d.kind} />
                  <span className="font-medium">“{d.inputs.candidate.content}”</span>
                  <time className="ml-auto text-xs text-muted-foreground tabular-nums">
                    {new Date(d.occurredAt).toISOString().replace('T', ' ').slice(0, 19)}
                  </time>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{d.reason}</p>
                  {d.inputs.comparisons.length > 0 && (
                    <details>
                      <summary className="cursor-pointer text-xs text-muted-foreground">
                        Compared with {d.inputs.comparisons.length} memor
                        {d.inputs.comparisons.length === 1 ? 'y' : 'ies'}
                      </summary>
                      <ul className="mt-2 space-y-1 text-xs">
                        {d.inputs.comparisons.map((c) => (
                          <li key={c.memoryId} className="flex gap-2">
                            <span className="w-24 font-mono text-muted-foreground">
                              {c.relation}
                            </span>
                            <span className="w-12 tabular-nums">{c.similarity.toFixed(2)}</span>
                            <span>{c.content}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <p className="text-xs text-muted-foreground">
                    importance {d.inputs.candidate.importance.toFixed(2)}
                    {d.inputs.source.turnIndex !== null && ` · turn ${d.inputs.source.turnIndex}`}
                    {d.affectedMemoryIds.length > 0 &&
                      ` · changed ${d.affectedMemoryIds.length} ${d.affectedMemoryIds.length === 1 ? 'memory' : 'memories'}`}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
