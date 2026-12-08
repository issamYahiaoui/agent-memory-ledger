import type { TenantId } from '../../memories/domain/value-objects.js';

export interface ApiKeyRecord {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly prefix: string;
  readonly hash: string;
  readonly createdAt: Date;
  /** Null while the key works; set once, when it is revoked. */
  readonly revokedAt: Date | null;
}

/** Storage of hashed API keys. */
export abstract class ApiKeyStore {
  /** The tenant owning an unrevoked key with this hash, or null. */
  abstract findTenantByHash(hash: string): Promise<TenantId | null>;
  /** Stores the key; a key whose hash is already stored is left as it is. */
  abstract insert(record: ApiKeyRecord): Promise<void>;
  /** Every key, or one tenant's, revoked ones included, oldest first. */
  abstract list(tenantId?: TenantId): Promise<ApiKeyRecord[]>;
  /**
   * Sets `revokedAt` on the key with this id unless it is already set, and returns the key as it
   * now is; null when no key has this id.
   */
  abstract revoke(id: string, at: Date): Promise<ApiKeyRecord | null>;
}

/** Source of key material; the system one reads the OS CSPRNG. */
export abstract class RandomSource {
  abstract bytes(length: number): Uint8Array;
}

export class ApiKeyNotFoundError extends Error {
  readonly code = 'api_key_not_found';

  constructor(readonly keyId: string) {
    super(`No API key with id ${keyId}`);
    this.name = 'ApiKeyNotFoundError';
  }
}

/** The request carries a valid tenant key, but the route needs the admin key. */
export class ForbiddenError extends Error {
  readonly code = 'forbidden';

  constructor(message = 'This route needs the admin key') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class UnauthenticatedError extends Error {
  readonly code = 'unauthenticated';

  constructor(message = 'A valid API key is required') {
    super(message);
    this.name = 'UnauthenticatedError';
  }
}
