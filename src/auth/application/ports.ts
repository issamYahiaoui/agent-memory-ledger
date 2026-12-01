import type { TenantId } from '../../memories/domain/value-objects.js';

export interface ApiKeyRecord {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly prefix: string;
  readonly hash: string;
  readonly createdAt: Date;
}

/** Storage of hashed API keys. */
export abstract class ApiKeyStore {
  /** The tenant owning an unrevoked key with this hash, or null. */
  abstract findTenantByHash(hash: string): Promise<TenantId | null>;
  /** Stores the key; a key whose hash is already stored is left as it is. */
  abstract insert(record: ApiKeyRecord): Promise<void>;
}

/** Source of key material; the system one reads the OS CSPRNG. */
export abstract class RandomSource {
  abstract bytes(length: number): Uint8Array;
}

export class UnauthenticatedError extends Error {
  readonly code = 'unauthenticated';

  constructor(message = 'A valid API key is required') {
    super(message);
    this.name = 'UnauthenticatedError';
  }
}
