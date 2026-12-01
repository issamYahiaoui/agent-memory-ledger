import { connection } from 'next/server';
import { ledger } from '@/lib/ledger';
import { RecallPlayground } from './playground';

export const metadata = { title: 'Recall playground · Ledger' };

/** Try a query against a subject's memories and see why each result scored what it did. */
export default async function RecallPage() {
  // Every view reads live data from the API at request time.
  await connection();
  const subjects = await ledger().subjects();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Recall playground</h1>
        <p className="text-sm text-muted-foreground">
          Each bar is the score: similarity, recency and importance, each times its weight.
        </p>
      </div>
      {subjects.length === 0 ? (
        <p className="text-sm text-muted-foreground">No memories yet for this tenant.</p>
      ) : (
        <RecallPlayground subjects={subjects.map((s) => s.subjectId)} />
      )}
    </div>
  );
}
