import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import type * as schema from './schema.js';

/** Any Drizzle Postgres database over the ledger schema, whatever the driver. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
/** A transaction handle: the same query API as `Db`, scoped to one transaction. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * What the Drizzle adapters need from a database: the query API and nothing else. The service
 * provides it over a node-postgres pool (`Database`); the browser playground over PGlite. Kept
 * free of Nest and of any driver so the adapters run in both.
 */
export abstract class SqlDatabase {
  abstract readonly db: Db;
}
