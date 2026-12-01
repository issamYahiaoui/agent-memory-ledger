import { ConfigService } from '@nestjs/config';
import type { Env } from '../../src/config/env.js';
import { PrismaService } from '../../src/shared/prisma.service.js';

/** The integration database. CI provides one; locally, `docker compose up -d db` does. */
export function testDatabaseUrl(): string {
  const url = process.env['DATABASE_URL'];
  if (url === undefined || url === '') {
    throw new Error('DATABASE_URL must point at a migrated Postgres to run integration tests');
  }
  return url;
}

export function connectPrisma(): PrismaService {
  return new PrismaService(
    new ConfigService<Env, true>({ DATABASE_URL: testDatabaseUrl(), PORT: 0 }),
  );
}

/** TRUNCATE skips the row-level append-only trigger, which is what a test reset needs. */
export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE ledger_events, memories RESTART IDENTITY CASCADE');
}
