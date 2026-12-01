import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { RegisterApiKey } from './application/auth-use-cases.js';

/**
 * Registers `BOOTSTRAP_API_KEY` for `BOOTSTRAP_TENANT_ID` at startup, so a fresh deployment or
 * `docker compose up` has one working key without a manual step. Idempotent.
 */
@Injectable()
export class BootstrapApiKey implements OnApplicationBootstrap {
  private readonly logger = new Logger(BootstrapApiKey.name);

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly register: RegisterApiKey,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const key = this.config.get('BOOTSTRAP_API_KEY', { infer: true });
    if (key === undefined) return;
    const tenant = this.config.get('BOOTSTRAP_TENANT_ID', { infer: true });
    await this.register.execute(tenant, key, 'bootstrap');
    this.logger.log(`Bootstrap API key registered for tenant ${tenant}`);
  }
}
