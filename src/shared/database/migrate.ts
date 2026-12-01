// Applies the SQL migrations in `drizzle/`. Run by `pnpm db:migrate` and the compose `migrate` job.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { envSchema } from '../../config/env.js';

const env = envSchema.parse(process.env);
const pool = new Pool({ connectionString: env.DATABASE_URL });
try {
  await migrate(drizzle({ client: pool }), { migrationsFolder: 'drizzle' });
} finally {
  await pool.end();
}
