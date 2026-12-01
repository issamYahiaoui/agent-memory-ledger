import { Controller, Get } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Public } from './auth/api/auth.decorators.js';
import { Database } from './shared/database/database.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly database: Database) {}

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    await this.database.db.execute(sql`SELECT 1`);
    return { status: 'ok' };
  }
}
