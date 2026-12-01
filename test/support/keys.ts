import type { INestApplication } from '@nestjs/common';
import { IssueApiKey } from '../../src/auth/application/auth-use-cases.js';

/** Issues one API key per tenant through the real use case; `as(tenant)` gives its header. */
export class TenantKeys {
  private readonly keys = new Map<string, string>();

  constructor(private readonly app: INestApplication) {}

  async issue(...tenants: string[]): Promise<void> {
    this.keys.clear();
    for (const tenant of tenants) {
      const issued = await this.app.get(IssueApiKey).execute(tenant, 'e2e');
      this.keys.set(tenant, issued.apiKey);
    }
  }

  as(tenant: string): { authorization: string } {
    const key = this.keys.get(tenant);
    if (key === undefined) throw new Error(`No key issued for ${tenant}`);
    return { authorization: `Bearer ${key}` };
  }
}
