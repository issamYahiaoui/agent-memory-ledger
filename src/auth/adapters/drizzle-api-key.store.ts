import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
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
        revokedAt: record.revokedAt,
      })
      .onConflictDoNothing({ target: apiKeys.keyHash });
  }

  async list(tenantId?: TenantId): Promise<ApiKeyRecord[]> {
    const rows = await this.database.db
      .select()
      .from(apiKeys)
      .where(tenantId === undefined ? undefined : eq(apiKeys.tenantId, tenantId))
      .orderBy(asc(apiKeys.createdAt), asc(apiKeys.id));
    return rows.map(toRecord);
  }

  async revoke(id: string, at: Date): Promise<ApiKeyRecord | null> {
    // Only the first revocation sets the time; a second one reads the key back unchanged.
    const [revoked] = await this.database.db
      .update(apiKeys)
      .set({ revokedAt: at })
      .where(and(eq(apiKeys.id, id), isNull(apiKeys.revokedAt)))
      .returning();
    if (revoked !== undefined) return toRecord(revoked);
    const [existing] = await this.database.db.select().from(apiKeys).where(eq(apiKeys.id, id));
    return existing === undefined ? null : toRecord(existing);
  }
}

function toRecord(row: typeof apiKeys.$inferSelect): ApiKeyRecord {
  return {
    id: row.id,
    tenantId: TenantId(row.tenantId),
    name: row.name,
    prefix: row.prefix,
    hash: row.keyHash,
    createdAt: row.createdAt,
    revokedAt: row.revokedAt,
  };
}

@Injectable()
export class CryptoRandomSource extends RandomSource {
  bytes(length: number): Uint8Array {
    return randomBytes(length);
  }
}
