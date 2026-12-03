'use client';

import { CodeBlock } from '@/components/blocks';
import { PageHead } from '@/components/page';

const ENV = `# .env next to the inspector
LEDGER_API_URL=http://localhost:3000
LEDGER_API_KEY=lk_...`;

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <section className="page narrow">
      <PageHead title="The Ledger API could not be reached" intro={error.message} />
      <CodeBlock title="check these settings" lang="sh" source={ENV} />
      <div>
        <button type="button" className="btn outline" onClick={reset}>
          Try again
        </button>
      </div>
    </section>
  );
}
