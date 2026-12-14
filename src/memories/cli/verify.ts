// Checks the `memories` projection against the ledger: `pnpm ledger:verify`. Rebuilds every
// memory from `ledger_events` and compares it with its row, for all tenants. Read-only.
// Exit 0: consistent. Exit 1: drift, one line per memory id. Exit 2: could not run.
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { envSchema, type Env } from '../../config/env.js';
import { Database } from '../../shared/database/database.js';
import { DrizzleLedgerAudit } from '../adapters/drizzle-ledger.audit.js';
import { VerifyLedger } from '../application/verify-ledger.js';
import { VERIFY_EXIT, verifyReport } from './verify-report.js';

const settings = z.object({ DATABASE_URL: envSchema.shape.DATABASE_URL }).safeParse(process.env);
if (!settings.success) {
  console.error(`ledger:verify needs DATABASE_URL: ${z.prettifyError(settings.error)}`);
  process.exit(VERIFY_EXIT.error);
}

const database = new Database(new ConfigService<Env, true>(settings.data));
try {
  const { lines, exitCode } = verifyReport(
    await new VerifyLedger(new DrizzleLedgerAudit(database)).execute(),
  );
  for (const line of lines) console.log(line);
  process.exitCode = exitCode;
} catch (error) {
  console.error(`ledger:verify failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = VERIFY_EXIT.error;
} finally {
  await database.onModuleDestroy();
}
