import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { sql } from 'drizzle-orm';
import { Public } from './auth/api/auth.decorators.js';
import { Database } from './shared/database/database.js';

/** Unauthenticated and not rate limited: load balancers and smoke tests poll it. */
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly database: Database) {}

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    await this.database.db.execute(sql`SELECT 1`);
    return { status: 'ok' };
  }
}
