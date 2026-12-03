import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Env } from '../../config/env.js';
import * as schema from './schema.js';
import { SqlDatabase } from './sql-database.js';

export type { Db, Tx } from './sql-database.js';

/** One connection pool per process, closed with the application. */
@Injectable()
export class Database extends SqlDatabase implements OnModuleDestroy {
  readonly pool: Pool;
  readonly db: NodePgDatabase<typeof schema>;

  constructor(config: ConfigService<Env, true>) {
    super();
    this.pool = new Pool({ connectionString: config.get('DATABASE_URL', { infer: true }) });
    this.db = drizzle({ client: this.pool, schema });
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
