import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { drizzle } from 'drizzle-orm/pglite';
import { HeuristicFactExtractor } from '../../../src/extraction/adapters/heuristic-fact.extractor.js';
import { IngestConversation } from '../../../src/extraction/application/ingest-conversation.js';
import type { ConversationTurn } from '../../../src/extraction/domain/conversation.js';
import { DrizzleMemoryRepository } from '../../../src/memories/adapters/drizzle-memory.repository.js';
import { RandomUuidGenerator, SystemClock } from '../../../src/memories/adapters/system-clock.js';
import { ForgetMemory } from '../../../src/memories/application/forget-memory.js';
import {
  GetMemoryHistory,
  ListMemories,
} from '../../../src/memories/application/memory-use-cases.js';
import type { Clock } from '../../../src/memories/application/ports.js';
import { SubjectId, TenantId } from '../../../src/memories/domain/value-objects.js';
import { DrizzleDecisionLedger } from '../../../src/policy/adapters/drizzle-decision.ledger.js';
import { EmbeddingFactComparator } from '../../../src/policy/adapters/embedding-fact.comparator.js';
import { JoinFactMerger } from '../../../src/policy/adapters/join-fact.merger.js';
import { LexicalFactComparator } from '../../../src/policy/adapters/lexical-fact.comparator.js';
import { ApplyPolicy, ListDecisions } from '../../../src/policy/application/apply-policy.js';
import type { FactComparator } from '../../../src/policy/application/ports.js';
import { DrizzleRecallIndex } from '../../../src/retrieval/adapters/drizzle-recall.index.js';
import { HashingEmbedder } from '../../../src/retrieval/adapters/hashing.embedder.js';
import { Recall } from '../../../src/retrieval/application/recall.js';
import { assertValidSettings, type RecallWeights } from '../../../src/retrieval/domain/scoring.js';
import * as schema from '../../../src/shared/database/schema.js';
import { SqlDatabase, type Db } from '../../../src/shared/database/sql-database.js';
import { MIGRATIONS, statements } from './migrations.js';
import { SessionForgetConfirmation } from './session-forget-confirmation.js';

/** Everything in the playground belongs to one tenant; there is no auth in a single tab. */
export const PLAYGROUND_TENANT = 'playground';

/** The service defaults (see `.env.example`), so the playground decides what the API would. */
export const DEFAULT_WEIGHTS: RecallWeights = { similarity: 0.6, recency: 0.2, importance: 0.2 };
const HALF_LIFE_DAYS = 30;
const MIN_IMPORTANCE = 0.2;

export type ComparatorKind = 'lexical' | 'embedding';

export interface PlaygroundLedgerOptions {
  readonly comparator?: ComparatorKind;
  readonly clock?: Clock;
}

/**
 * The composition root of the browser playground: the service's own domain, use cases and Drizzle
 * adapters, wired by hand onto PGlite (Postgres compiled to WebAssembly, with pgvector) instead of
 * a node-postgres pool, the heuristic extractor and the hashing embedder. Nothing leaves the tab.
 */
export async function createPlaygroundLedger(options: PlaygroundLedgerOptions = {}) {
  const client = await PGlite.create({ extensions: { vector } });
  for (const migration of MIGRATIONS) {
    for (const statement of statements(migration)) {
      await client.exec(statement);
    }
  }
  const database = new PgliteDatabase(drizzle({ client, schema }));

  const clock = options.clock ?? new SystemClock();
  const ids = new RandomUuidGenerator();
  const embedder = new HashingEmbedder();
  const memories = new DrizzleMemoryRepository(database);
  const comparator: FactComparator =
    options.comparator === 'embedding'
      ? new EmbeddingFactComparator(embedder)
      : new LexicalFactComparator();
  const policy = new ApplyPolicy(
    memories,
    comparator,
    new JoinFactMerger(),
    new DrizzleDecisionLedger(database),
    clock,
    ids,
    { minImportance: MIN_IMPORTANCE },
  );
  const settings = { weights: DEFAULT_WEIGHTS, halfLifeDays: HALF_LIFE_DAYS };
  assertValidSettings(settings);

  const ingest = new IngestConversation(new HeuristicFactExtractor(), policy, ids);
  const recall = new Recall(new DrizzleRecallIndex(database), embedder, clock, settings);
  const listMemories = new ListMemories(memories);
  const history = new GetMemoryHistory(memories);
  const decisions = new ListDecisions(new DrizzleDecisionLedger(database));
  const forget = new ForgetMemory(memories, new SessionForgetConfirmation(), clock, ids);
  const tenantId = PLAYGROUND_TENANT;

  return {
    embedder: embedder.model,
    comparator: options.comparator ?? 'lexical',
    remember: (subjectId: string, turns: readonly ConversationTurn[]) =>
      ingest.execute({ tenantId, subjectId, turns }),
    recall: (subjectId: string, query: string, weights?: RecallWeights) =>
      recall.execute({ tenantId, subjectId, query, limit: 10, weights }),
    memories: (subjectId: string) =>
      listMemories.execute({ tenantId, subjectId, includeInactive: true }),
    history: (memoryId: string) => history.execute(tenantId, memoryId),
    decisions: (subjectId: string) => decisions.execute(TenantId(tenantId), SubjectId(subjectId)),
    /** Two calls, as in the API: a preview that issues a token, then the forget itself. */
    forget: async (memoryId: string, reason: string) => {
      const preview = await forget.execute({ tenantId, memoryId, reason });
      if (preview.status !== 'confirmation_required') return preview;
      return forget.execute({
        tenantId,
        memoryId,
        reason,
        confirmationToken: preview.confirmationToken,
      });
    },
    close: () => client.close(),
  };
}

/** The adapters' database handle over PGlite instead of a node-postgres pool. */
class PgliteDatabase extends SqlDatabase {
  constructor(readonly db: Db) {
    super();
  }
}

export type PlaygroundLedger = Awaited<ReturnType<typeof createPlaygroundLedger>>;
