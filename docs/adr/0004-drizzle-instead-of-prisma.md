# 0004. Drizzle ORM and drizzle-kit migrations instead of Prisma

- Status: accepted (supersedes the Prisma choice made in M1)
- Date: 2026-12-01

## Context

M1 used Prisma 7. The series standards (4.3) now require Drizzle ORM with drizzle-kit
migrations for every SQL database. Prisma also needed a generated client in `src/generated/` and
a `postinstall` step.

## Decision

- The schema lives in `src/shared/database/schema.ts`. `drizzle-kit generate` writes SQL
  migrations to `drizzle/`; hand edits are limited to what drizzle-kit cannot express (the
  `vector` extension and the append-only triggers on `ledger_events` and `policy_decisions`).
- Migrations run through `drizzle-orm/node-postgres/migrator` (`pnpm db:migrate`, the compose
  `migrate` job), so the runtime image does not need drizzle-kit.
- Write helpers (`commitInTransaction`) are exported by the memories adapter, so another
  context (the decision ledger) can write memory events and its own rows in one transaction.

## Consequences

No code generation and no binary engine. The pgvector column is a small `customType` with no
fixed dimension until the retrieval context picks an embedder (M3). The M1 migration history was
regenerated; the project had no deployed database, so nothing was migrated in place.
