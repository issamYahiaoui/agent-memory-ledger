import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '../../memories/application/ports.js';
import { TenantId } from '../../memories/domain/value-objects.js';
import {
  API_KEY_RANDOM_BYTES,
  displayPrefix,
  hashApiKey,
  issueApiKey,
  MalformedApiKeyError,
  sameKeyHash,
} from '../domain/api-key.js';
import {
  ApiKeyNotFoundError,
  ApiKeyStore,
  ForbiddenError,
  RandomSource,
  UnauthenticatedError,
  type ApiKeyRecord,
} from './ports.js';

export interface IssuedKey {
  readonly id: string;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly prefix: string;
  readonly createdAt: Date;
  /** Shown once; only the hash is stored. */
  readonly apiKey: string;
}

/** Creates a new API key for a tenant. */
@Injectable()
export class IssueApiKey {
  constructor(
    private readonly keys: ApiKeyStore,
    private readonly random: RandomSource,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(tenantId: string, name: string): Promise<IssuedKey> {
    const tenant = TenantId(tenantId);
    const key = issueApiKey(this.random.bytes(API_KEY_RANDOM_BYTES));
    const record: ApiKeyRecord = {
      id: this.ids.next(),
      tenantId: tenant,
      name,
      prefix: key.prefix,
      hash: key.hash,
      createdAt: this.clock.now(),
      revokedAt: null,
    };
    await this.keys.insert(record);
    const { id, prefix, createdAt } = record;
    return { id, tenantId: tenant, name, prefix, createdAt, apiKey: key.plaintext };
  }
}

/** Registers a key whose plaintext comes from configuration (the bootstrap key). Idempotent. */
@Injectable()
export class RegisterApiKey {
  constructor(
    private readonly keys: ApiKeyStore,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(tenantId: string, plaintext: string, name: string): Promise<void> {
    await this.keys.insert({
      id: this.ids.next(),
      tenantId: TenantId(tenantId),
      name,
      prefix: displayPrefix(plaintext),
      hash: hashApiKey(plaintext),
      createdAt: this.clock.now(),
      revokedAt: null,
    });
  }
}

/** Every key, or one tenant's, revoked ones included. Hashes stay inside; see the API mapping. */
@Injectable()
export class ListApiKeys {
  constructor(private readonly keys: ApiKeyStore) {}

  execute(tenantId?: string): Promise<ApiKeyRecord[]> {
    return this.keys.list(tenantId === undefined ? undefined : TenantId(tenantId));
  }
}

/** Revokes a key: from then on it authenticates nothing. Revoking twice keeps the first time. */
@Injectable()
export class RevokeApiKey {
  constructor(
    private readonly keys: ApiKeyStore,
    private readonly clock: Clock,
  ) {}

  async execute(id: string): Promise<ApiKeyRecord> {
    const revoked = await this.keys.revoke(id, this.clock.now());
    if (revoked === null) throw new ApiKeyNotFoundError(id);
    return revoked;
  }
}

/**
 * Checks the admin key, which is configured rather than stored and belongs to no tenant. A tenant
 * key is recognised and refused with `ForbiddenError`; anything else is `UnauthenticatedError`.
 * Without a configured admin key every request is refused, so the admin routes are off.
 */
export class AuthenticateAdmin {
  constructor(
    private readonly keys: ApiKeyStore,
    private readonly adminKeyHash: string | null,
  ) {}

  async execute(presented: string | undefined): Promise<void> {
    const hash = presentedHash(presented, 'A valid admin key is required');
    if (this.adminKeyHash !== null && sameKeyHash(hash, this.adminKeyHash)) return;
    if ((await this.keys.findTenantByHash(hash)) !== null) throw new ForbiddenError();
    throw new UnauthenticatedError('A valid admin key is required');
  }
}

/** Resolves a presented key to its tenant, or throws `UnauthenticatedError`. */
@Injectable()
export class AuthenticateApiKey {
  constructor(private readonly keys: ApiKeyStore) {}

  async execute(presented: string | undefined): Promise<TenantId> {
    const hash = presentedHash(presented);
    const tenant = await this.keys.findTenantByHash(hash);
    if (tenant === null) {
      throw new UnauthenticatedError();
    }
    return tenant;
  }
}

/** The hash of a presented key; a missing or malformed one is `UnauthenticatedError`. */
function presentedHash(presented: string | undefined, message?: string): string {
  if (presented === undefined || presented.length === 0) {
    throw new UnauthenticatedError(message);
  }
  try {
    return hashApiKey(presented);
  } catch (error) {
    if (error instanceof MalformedApiKeyError) throw new UnauthenticatedError(message);
    throw error;
  }
}
