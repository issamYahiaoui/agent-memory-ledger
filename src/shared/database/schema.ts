// Ledger persistence.
//
// `ledger_events` is the source of truth: an append-only log of domain events, one stream per
// memory. `memories` is a projection of those events kept in the same transaction so reads stay
// cheap; it can always be rebuilt from the ledger.
import { sql } from 'drizzle-orm';
import {
  bigserial,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/** pgvector column without a fixed dimension: the configured embedder decides it. */
const vector = customType<{ data: number[]; driverData: string }>({
  dataType: () => 'vector',
  toDriver: (value) => `[${value.join(',')}]`,
  fromDriver: (value) => JSON.parse(value) as number[],
});

const timestamptz = (name: string) => timestamp(name, { precision: 3, withTimezone: true });

export const memoryStatus = pgEnum('memory_status', ['active', 'superseded', 'forgotten']);

export const memories = pgTable(
  'memories',
  {
    id: uuid('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    subjectId: text('subject_id').notNull(),
    content: text('content').notNull(),
    importance: doublePrecision('importance').notNull(),
    status: memoryStatus('status').notNull(),
    supersededBy: uuid('superseded_by'),
    contradicts: uuid('contradicts').array().notNull(),
    version: integer('version').notNull(),
    createdAt: timestamptz('created_at').notNull(),
    updatedAt: timestamptz('updated_at').notNull(),
    /** When the current content was said; recall measures recency from here. */
    statedAt: timestamptz('stated_at').notNull(),
    /** Embedding of `content`, cleared whenever the content changes; filled lazily by recall. */
    embedding: vector('embedding'),
    /** The embedder that produced `embedding`; a different configured embedder re-embeds. */
    embeddingModel: text('embedding_model'),
  },
  (t) => [
    index('memories_tenant_subject_status_idx').on(t.tenantId, t.subjectId, t.status),
    // Finds the memories recall has to embed without reading every row of a large subject.
    index('memories_active_embedding_model_idx')
      .on(t.tenantId, t.subjectId, t.embeddingModel)
      .where(sql`${t.status} = 'active'`),
    // HNSW indexes on `embedding`, one per embedder, are created at startup for the configured
    // model (`DrizzleHnswIndex`): the dimension is only known then.
  ],
);

export const ledgerEvents = pgTable(
  'ledger_events',
  {
    /** Global, gap-tolerant order of the whole ledger. */
    position: bigserial('position', { mode: 'number' }).primaryKey(),
    eventId: uuid('event_id').notNull(),
    tenantId: text('tenant_id').notNull(),
    memoryId: uuid('memory_id')
      .notNull()
      .references(() => memories.id, { onDelete: 'restrict' }),
    /** Version of the memory after this event; (memory_id, sequence) enforces optimistic concurrency. */
    sequence: integer('sequence').notNull(),
    type: text('type').notNull(),
    data: jsonb('data').notNull(),
    occurredAt: timestamptz('occurred_at').notNull(),
  },
  (t) => [
    uniqueIndex('ledger_events_event_id_key').on(t.eventId),
    uniqueIndex('ledger_events_memory_sequence_key').on(t.memoryId, t.sequence),
    index('ledger_events_tenant_position_idx').on(t.tenantId, t.position),
  ],
);

/** The decision ledger: one append-only row per write-policy decision, rejections included. */
export const policyDecisions = pgTable(
  'policy_decisions',
  {
    position: bigserial('position', { mode: 'number' }).primaryKey(),
    decisionId: uuid('decision_id').notNull(),
    tenantId: text('tenant_id').notNull(),
    subjectId: text('subject_id').notNull(),
    kind: text('kind').notNull(),
    reason: text('reason').notNull(),
    targetMemoryId: uuid('target_memory_id'),
    affectedMemoryIds: uuid('affected_memory_ids').array().notNull(),
    /** The candidate, its source and every comparison the policy saw. */
    inputs: jsonb('inputs').notNull(),
    /** The merger's statement and name for a complement; null for every other decision. */
    merge: jsonb('merge'),
    occurredAt: timestamptz('occurred_at').notNull(),
  },
  (t) => [
    uniqueIndex('policy_decisions_decision_id_key').on(t.decisionId),
    index('policy_decisions_tenant_subject_position_idx').on(t.tenantId, t.subjectId, t.position),
  ],
);

/** Per-tenant API keys. Only the SHA-256 of a key is stored. */
export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').primaryKey(),
    tenantId: text('tenant_id').notNull(),
    name: text('name').notNull(),
    /** The first characters of the key, to tell keys apart without revealing them. */
    prefix: text('prefix').notNull(),
    keyHash: text('key_hash').notNull(),
    createdAt: timestamptz('created_at').notNull(),
    revokedAt: timestamptz('revoked_at'),
  },
  (t) => [
    uniqueIndex('api_keys_key_hash_key').on(t.keyHash),
    index('api_keys_tenant_idx').on(t.tenantId),
  ],
);

/** What paid model calls cost per calendar month (UTC), for the monthly budget. */
export const llmSpend = pgTable('llm_spend', {
  /** `YYYY-MM`. */
  month: text('month').primaryKey(),
  costUsd: doublePrecision('cost_usd').notNull(),
});

/**
 * Countersign token ids that confirmed a forget, so each token works once. Same table, columns
 * and index as the stores in `agent-tool-confirm`, so a service using that library can share it.
 */
export const countersignSpentTokens = pgTable(
  'countersign_spent_tokens',
  {
    jti: text('jti').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    spentAt: timestamp('spent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('countersign_spent_tokens_expires_at_idx').on(t.expiresAt)],
);
