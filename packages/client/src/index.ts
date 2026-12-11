/**
 * Typed client for the Ledger HTTP API. It runs anywhere `fetch` does (Node 22, browsers, edge
 * runtimes) and validates every response with Zod, so a server change that breaks the contract
 * fails loudly at the boundary instead of deep inside the caller.
 */
import { z } from 'zod';

const isoDate = z.iso.datetime({ offset: true });

export const memorySchema = z.object({
  id: z.string(),
  subjectId: z.string(),
  content: z.string(),
  importance: z.number(),
  status: z.enum(['active', 'superseded', 'forgotten']),
  supersededBy: z.string().nullable(),
  contradicts: z.array(z.string()),
  version: z.number().int(),
  createdAt: isoDate,
  updatedAt: isoDate,
  /** When the current content was said; recall's recency counts from here. */
  statedAt: isoDate,
});
export type Memory = z.infer<typeof memorySchema>;

export const subjectSchema = z.object({
  subjectId: z.string(),
  activeMemories: z.number().int(),
  totalMemories: z.number().int(),
  lastUpdatedAt: isoDate,
});
export type Subject = z.infer<typeof subjectSchema>;

export const ledgerEventSchema = z.object({
  eventId: z.string(),
  type: z.string(),
  memoryId: z.string(),
  sequence: z.number().int(),
  occurredAt: isoDate,
  data: z.record(z.string(), z.unknown()),
});
export type LedgerEvent = z.infer<typeof ledgerEventSchema>;

export const decisionKindSchema = z.enum(['add', 'update', 'merge', 'reject', 'contradiction']);
export type DecisionKind = z.infer<typeof decisionKindSchema>;

export const decisionSchema = z.object({
  decisionId: z.string(),
  subjectId: z.string(),
  occurredAt: isoDate,
  kind: decisionKindSchema,
  reason: z.string(),
  /** The merger's statement and name (`join` or `llm`) for a complement; `null` otherwise. */
  merge: z.object({ content: z.string(), merger: z.string() }).nullable().default(null),
  targetMemoryId: z.string().nullable(),
  affectedMemoryIds: z.array(z.string()),
  inputs: z.object({
    candidate: z.object({
      content: z.string(),
      importance: z.number(),
      /** `null` when the fact came without a time and counts as said when written. */
      statedAt: isoDate.nullable(),
    }),
    source: z.object({ extractionId: z.string(), turnIndex: z.number().int().nullable() }),
    comparisons: z.array(
      z.object({
        memoryId: z.string(),
        content: z.string(),
        similarity: z.number(),
        relation: z.string(),
      }),
    ),
  }),
});
export type Decision = z.infer<typeof decisionSchema>;

export const ingestResultSchema = z.object({
  extractionId: z.string(),
  decisions: z.array(decisionSchema),
});
export type IngestResult = z.infer<typeof ingestResultSchema>;

const factorSchema = z.object({
  value: z.number(),
  weight: z.number(),
  contribution: z.number(),
});

export const recallResultSchema = z.object({
  embedder: z.string(),
  results: z.array(
    z.object({
      memory: memorySchema,
      score: z.number(),
      breakdown: z.object({
        similarity: factorSchema.extend({ cosine: z.number() }),
        recency: factorSchema.extend({ ageDays: z.number() }),
        importance: factorSchema,
      }),
    }),
  ),
});
export type RecallResult = z.infer<typeof recallResultSchema>;
export type RecalledMemory = RecallResult['results'][number];

export const forgetResultSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('confirmation_required'),
    memory: memorySchema,
    confirmationToken: z.string(),
    expiresAt: isoDate,
  }),
  z.object({ status: z.literal('forgotten'), memory: memorySchema }),
]);
export type ForgetResult = z.infer<typeof forgetResultSchema>;

export const apiKeySchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  name: z.string(),
  prefix: z.string(),
  createdAt: isoDate,
  revokedAt: isoDate.nullable(),
});
export type ApiKey = z.infer<typeof apiKeySchema>;

export const issuedApiKeySchema = apiKeySchema.extend({ apiKey: z.string() });
export type IssuedApiKey = z.infer<typeof issuedApiKeySchema>;

const errorBodySchema = z
  .object({
    message: z.union([z.string(), z.array(z.string())]).optional(),
    error: z.string().optional(),
  })
  .loose();

export interface RecallWeights {
  similarity: number;
  recency: number;
  importance: number;
}

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
  /** When the turn was said, ISO 8601 with a zone; facts from it are dated with it. */
  occurredAt?: string;
}

export interface LedgerClientOptions {
  /** e.g. `http://localhost:3000` */
  baseUrl: string;
  /** A tenant API key (`lk_…`), or the admin key for the key management methods. */
  apiKey: string;
  /** Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

/** A non-2xx answer from the API, with its status and the server's error code when it sent one. */
export class LedgerApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'LedgerApiError';
  }
}

export class LedgerClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: LedgerClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchFn = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  /** Records a memory directly, with the reason for writing it (bypasses the write policy). */
  addMemory(input: {
    subjectId: string;
    content: string;
    reason: string;
    importance?: number;
    /** When the fact was said, ISO 8601 with a zone; defaults to now. */
    statedAt?: string;
  }): Promise<Memory> {
    return this.request('POST', '/memories', memorySchema, input);
  }

  /** Every subject the tenant holds memories about, most recently updated first. */
  subjects(): Promise<Subject[]> {
    return this.request('GET', '/subjects', z.array(subjectSchema));
  }

  listMemories(subjectId: string, options: { includeInactive?: boolean } = {}): Promise<Memory[]> {
    const query = new URLSearchParams({
      subjectId,
      includeInactive: String(options.includeInactive ?? false),
    });
    return this.request('GET', `/memories?${query.toString()}`, z.array(memorySchema));
  }

  getMemory(id: string): Promise<Memory> {
    return this.request('GET', `/memories/${encodeURIComponent(id)}`, memorySchema);
  }

  /** The ledger entries of one memory, oldest first. */
  memoryEvents(id: string): Promise<LedgerEvent[]> {
    return this.request(
      'GET',
      `/memories/${encodeURIComponent(id)}/events`,
      z.array(ledgerEventSchema),
    );
  }

  /** Extracts facts from the turns; each goes through the write policy. */
  ingestConversation(subjectId: string, turns: Turn[]): Promise<IngestResult> {
    return this.request('POST', '/conversations', ingestResultSchema, { subjectId, turns });
  }

  /** The decision ledger of one subject, oldest first. */
  decisions(subjectId: string): Promise<Decision[]> {
    const query = new URLSearchParams({ subjectId });
    return this.request('GET', `/decisions?${query.toString()}`, z.array(decisionSchema));
  }

  recall(input: {
    subjectId: string;
    query: string;
    limit?: number;
    weights?: RecallWeights;
  }): Promise<RecallResult> {
    return this.request('POST', '/recall', recallResultSchema, input);
  }

  /** Without a token: a preview and a token. With the token from the preview: forgets. */
  forget(id: string, reason: string, confirmationToken?: string): Promise<ForgetResult> {
    return this.request('POST', `/memories/${encodeURIComponent(id)}/forget`, forgetResultSchema, {
      reason,
      ...(confirmationToken === undefined ? {} : { confirmationToken }),
    });
  }

  /** Admin key only. Issues a key for a tenant; `apiKey` in the result is shown this once. */
  issueKey(input: { tenantId: string; name?: string }): Promise<IssuedApiKey> {
    return this.request('POST', '/admin/keys', issuedApiKeySchema, input);
  }

  /** Admin key only. Every key, or one tenant's, revoked ones included; never the key itself. */
  listKeys(tenantId?: string): Promise<ApiKey[]> {
    const query = tenantId === undefined ? '' : `?${new URLSearchParams({ tenantId }).toString()}`;
    return this.request('GET', `/admin/keys${query}`, z.array(apiKeySchema));
  }

  /** Admin key only. The key gets 401 from its next request on. */
  revokeKey(id: string): Promise<ApiKey> {
    return this.request('POST', `/admin/keys/${encodeURIComponent(id)}/revoke`, apiKeySchema);
  }

  health(): Promise<{ status: 'ok' }> {
    return this.request('GET', '/health', z.object({ status: z.literal('ok') }));
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    schema: z.ZodType<T>,
    body?: unknown,
  ): Promise<T> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.options.apiKey}`,
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const parsed = errorBodySchema.safeParse(payload);
      const message = parsed.success ? parsed.data.message : undefined;
      throw new LedgerApiError(
        response.status,
        parsed.success ? parsed.data.error : undefined,
        (Array.isArray(message) ? message.join('; ') : message) ??
          `${method} ${path} failed with ${response.status}`,
      );
    }
    return schema.parse(payload);
  }
}
