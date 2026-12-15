import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import type { Env } from '../../src/config/env.js';
import { Database } from '../../src/shared/database/database.js';

/** The integration database. CI provides one; locally, `docker compose up -d db` does. */
export function testDatabaseUrl(): string {
  const url = process.env['DATABASE_URL'];
  if (url === undefined || url === '') {
    throw new Error('DATABASE_URL must point at a migrated Postgres to run integration tests');
  }
  return url;
}

export function connectDatabase(): Database {
  return new Database(
    new ConfigService<Env, true>({
      DATABASE_URL: testDatabaseUrl(),
      PORT: 0,
      LLM_BASE_URL: 'http://localhost',
      POLICY_MIN_IMPORTANCE: 0.2,
    }),
  );
}

/** TRUNCATE skips the row-level append-only triggers, which is what a test reset needs. */
export async function resetDatabase(database: Database): Promise<void> {
  await database.db.execute(
    sql.raw(
      'TRUNCATE TABLE api_keys, policy_decisions, ledger_events, memories, llm_spend, countersign_spent_tokens RESTART IDENTITY CASCADE',
    ),
  );
}
