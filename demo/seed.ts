// Seeds a running Ledger with a short, deterministic story for the demo, the walkthrough and the
// deploy smoke test: `node demo/seed.ts` (Node 22 strips the types). Needs LEDGER_API_URL and
// LEDGER_API_KEY; prints each policy decision as it is taken.
import { LedgerClient } from '../packages/client/dist/index.js';

const baseUrl = process.env['LEDGER_API_URL'] ?? 'http://localhost:3000';
const apiKey = process.env['LEDGER_API_KEY'];
if (apiKey === undefined) {
  console.error('LEDGER_API_KEY is required');
  process.exit(2);
}
const ledger = new LedgerClient({ baseUrl, apiKey });
const subject = process.env['LEDGER_SUBJECT'] ?? 'ada';

const conversations: string[][] = [
  ['I like green tea in the morning.', 'I work night shifts at the hospital.'],
  ['I like green tea in the morning.'],
  ['I like green tea with jasmine in the morning.', 'I am allergic to peanuts.'],
  ['I do not work night shifts at the hospital.'],
];

for (const turns of conversations) {
  const { decisions } = await ledger.ingestConversation(
    subject,
    turns.map((content) => ({ role: 'user' as const, content })),
  );
  for (const d of decisions) {
    console.log(`${d.kind.padEnd(13)} ${d.inputs.candidate.content}  (${d.reason})`);
  }
}
