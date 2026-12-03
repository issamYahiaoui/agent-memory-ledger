import { connection } from 'next/server';
import { PageHead } from '@/components/page';
import { ledger } from '@/lib/ledger';
import { RecallPlayground } from './playground';

export const metadata = { title: 'Recall playground · Ledger' };

/** Try a query against a subject's memories and see why each result scored what it did. */
export default async function RecallPage() {
  // Every view reads live data from the API at request time.
  await connection();
  const subjects = await ledger().subjects();
  return (
    <section className="page">
      <PageHead
        title="Recall playground"
        intro="Each bar is the score: similarity, recency and importance, each times its weight."
      />
      {subjects.length === 0 ? (
        <p className="meta">No memories yet for this tenant.</p>
      ) : (
        <RecallPlayground subjects={subjects.map((s) => s.subjectId)} />
      )}
    </section>
  );
}
