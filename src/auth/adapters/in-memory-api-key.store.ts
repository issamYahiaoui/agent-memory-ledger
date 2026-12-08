import type { TenantId } from '../../memories/domain/value-objects.js';
import { ApiKeyStore, RandomSource, type ApiKeyRecord } from '../application/ports.js';

/** Deterministic fake of the key store for unit tests. */
export class InMemoryApiKeyStore extends ApiKeyStore {
  readonly records: ApiKeyRecord[] = [];

  findTenantByHash(hash: string): Promise<TenantId | null> {
    const record = this.records.find((r) => r.hash === hash && r.revokedAt === null);
    return Promise.resolve(record?.tenantId ?? null);
  }

  insert(record: ApiKeyRecord): Promise<void> {
    if (!this.records.some((r) => r.hash === record.hash)) {
      this.records.push(record);
    }
    return Promise.resolve();
  }

  list(tenantId?: TenantId): Promise<ApiKeyRecord[]> {
    return Promise.resolve(
      this.records.filter((r) => tenantId === undefined || r.tenantId === tenantId),
    );
  }

  revoke(id: string, at: Date): Promise<ApiKeyRecord | null> {
    const index = this.records.findIndex((r) => r.id === id);
    const record = this.records[index];
    if (record === undefined) return Promise.resolve(null);
    const revoked = { ...record, revokedAt: record.revokedAt ?? at };
    this.records[index] = revoked;
    return Promise.resolve(revoked);
  }
}

/** Counter-based bytes: each call returns a distinct, repeatable sequence. */
export class SequentialRandomSource extends RandomSource {
  private calls = 0;

  bytes(length: number): Uint8Array {
    this.calls += 1;
    return new Uint8Array(length).fill(this.calls % 256);
  }
}
