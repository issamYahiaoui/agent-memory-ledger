import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { TenantId } from '../../memories/domain/value-objects.js';
import { SqlDatabase } from '../../shared/database/sql-database.js';
import { apiKeys } from '../../shared/database/schema.js';
import { ApiKeyStore, RandomSource, type ApiKeyRecord } from '../application/ports.js';

@Injectable()
export class DrizzleApiKeyStore extends ApiKeyStore {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  async findTenantByHash(hash: string): Promise<TenantId | null> {
    const [row] = await this.database.db
      .select({ tenantId: apiKeys.tenantId })
      .from(apiKeys)
      .where(and(eq(apiKeys.keyHash, hash), isNull(apiKeys.revokedAt)))
      .limit(1);
    return row === undefined ? null : TenantId(row.tenantId);
  }

  async insert(record: ApiKeyRecord): Promise<void> {
    await this.database.db
      .insert(apiKeys)
      .values({
        id: record.id,
        tenantId: record.tenantId,
        name: record.name,
        prefix: record.prefix,
        keyHash: record.hash,
        createdAt: record.createdAt,
      })
      .onConflictDoNothing({ target: apiKeys.keyHash });
  }
}

@Injectable()
export class CryptoRandomSource extends RandomSource {
  bytes(length: number): Uint8Array {
    return randomBytes(length);
  }
}
