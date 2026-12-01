import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '../../memories/application/ports.js';
import { TenantId } from '../../memories/domain/value-objects.js';
import {
  API_KEY_RANDOM_BYTES,
  displayPrefix,
  hashApiKey,
  issueApiKey,
  MalformedApiKeyError,
} from '../domain/api-key.js';
import { ApiKeyStore, RandomSource, UnauthenticatedError } from './ports.js';

export interface IssuedKey {
  readonly tenantId: TenantId;
  readonly prefix: string;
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
    await this.keys.insert({
      id: this.ids.next(),
      tenantId: tenant,
      name,
      prefix: key.prefix,
      hash: key.hash,
      createdAt: this.clock.now(),
    });
    return { tenantId: tenant, prefix: key.prefix, apiKey: key.plaintext };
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
    });
  }
}

/** Resolves a presented key to its tenant, or throws `UnauthenticatedError`. */
@Injectable()
export class AuthenticateApiKey {
  constructor(private readonly keys: ApiKeyStore) {}

  async execute(presented: string | undefined): Promise<TenantId> {
    if (presented === undefined || presented.length === 0) {
      throw new UnauthenticatedError();
    }
    let hash: string;
    try {
      hash = hashApiKey(presented);
    } catch (error) {
      if (error instanceof MalformedApiKeyError) throw new UnauthenticatedError();
      throw error;
    }
    const tenant = await this.keys.findTenantByHash(hash);
    if (tenant === null) {
      throw new UnauthenticatedError();
    }
    return tenant;
  }
}
