import { z } from 'zod';
import type { ApiKeyRecord } from '../application/ports.js';
import type { IssuedKey } from '../application/auth-use-cases.js';

export const issueKeyBody = z.object({
  tenantId: z.string().min(1),
  /** What the key is for, to tell a tenant's keys apart when listing or revoking. */
  name: z.string().trim().min(1).max(100).default('api'),
});
export type IssueKeyBody = z.infer<typeof issueKeyBody>;

export const listKeysQuery = z.object({ tenantId: z.string().min(1).optional() });
export type ListKeysQuery = z.infer<typeof listKeysQuery>;

export const keyIdParam = z.uuid();

/** A key as the admin API shows it: never the hash, and the plaintext only when it is issued. */
export interface ApiKeyResponse {
  id: string;
  tenantId: string;
  name: string;
  prefix: string;
  createdAt: string;
  revokedAt: string | null;
}

export type IssuedKeyResponse = ApiKeyResponse & { apiKey: string };

export function toApiKeyResponse(r: ApiKeyRecord): ApiKeyResponse {
  return {
    id: r.id,
    tenantId: r.tenantId,
    name: r.name,
    prefix: r.prefix,
    createdAt: r.createdAt.toISOString(),
    revokedAt: r.revokedAt?.toISOString() ?? null,
  };
}

export function toIssuedKeyResponse(k: IssuedKey): IssuedKeyResponse {
  return {
    id: k.id,
    tenantId: k.tenantId,
    name: k.name,
    prefix: k.prefix,
    createdAt: k.createdAt.toISOString(),
    revokedAt: null,
    apiKey: k.apiKey,
  };
}
