import 'server-only';
import { LedgerClient } from '@agent-memory-ledger/client';
import { z } from 'zod';

/**
 * The inspector's one way to reach the Ledger API: the typed client, configured from the server
 * environment. The API key never reaches the browser; pages are server components and the recall
 * playground calls a server action.
 */
const env = z.object({
  LEDGER_API_URL: z.url().default('http://localhost:3000'),
  LEDGER_API_KEY: z.string().min(1, 'LEDGER_API_KEY must be set to a tenant API key'),
});

let client: LedgerClient | undefined;

export function ledger(): LedgerClient {
  if (client === undefined) {
    const config = env.parse(process.env);
    client = new LedgerClient({ baseUrl: config.LEDGER_API_URL, apiKey: config.LEDGER_API_KEY });
  }
  return client;
}

/** The first value of a search parameter. */
export function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
