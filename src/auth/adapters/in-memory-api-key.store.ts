import type { TenantId } from '../../memories/domain/value-objects.js';
import { ApiKeyStore, RandomSource, type ApiKeyRecord } from '../application/ports.js';

/** Deterministic fake of the key store for unit tests. */
export class InMemoryApiKeyStore extends ApiKeyStore {
  readonly records: ApiKeyRecord[] = [];

  findTenantByHash(hash: string): Promise<TenantId | null> {
    return Promise.resolve(this.records.find((r) => r.hash === hash)?.tenantId ?? null);
  }

  insert(record: ApiKeyRecord): Promise<void> {
    if (!this.records.some((r) => r.hash === record.hash)) {
      this.records.push(record);
    }
    return Promise.resolve();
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
