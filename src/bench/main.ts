// `make bench`: recall latency at 10k and 100k memories, how closely the HNSW index matches an
// exact search there, and the share of each write decision for each comparator.
// Needs DATABASE_URL (a migrated Postgres with pgvector). Writes bench/results.json.
import 'reflect-metadata';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { AppModule } from '../app.module.js';
import { IngestConversation } from '../extraction/application/ingest-conversation.js';
import { FactExtractor } from '../extraction/application/ports.js';
import { Clock, IdGenerator, MemoryRepository } from '../memories/application/ports.js';
import { SubjectId, TenantId } from '../memories/domain/value-objects.js';
import { EmbeddingFactComparator } from '../policy/adapters/embedding-fact.comparator.js';
import { LexicalFactComparator } from '../policy/adapters/lexical-fact.comparator.js';
import { ApplyPolicy } from '../policy/application/apply-policy.js';
import {
  DecisionLedger,
  FactComparator,
  FactMerger,
  POLICY_SETTINGS,
  type PolicySettings,
} from '../policy/application/ports.js';
import { hnswIndexName } from '../retrieval/adapters/drizzle-hnsw.index.js';
import { applyHnswSettings, nearestSearch } from '../retrieval/adapters/drizzle-recall.index.js';
import { HashingEmbedder } from '../retrieval/adapters/hashing.embedder.js';
import {
  AnnIndex,
  RECALL_SETTINGS,
  RecallIndex,
  type ScoringSettings,
} from '../retrieval/application/ports.js';
import { CANDIDATE_POOL_MIN, Recall } from '../retrieval/application/recall.js';
import { Database } from '../shared/database/database.js';
import { memories } from '../shared/database/schema.js';
import { DelayedEmbedder } from './delayed.embedder.js';
import { overlapAt, overlapQueries, type Neighbour } from './overlap.js';
import { measure } from './timing.js';
import { recallCorpus, writeWorkload } from './workload.js';

const env = z
  .object({
    BENCH_SIZES: z.string().default('10000,100000'),
    BENCH_RUNS: z.coerce.number().int().min(30).default(30),
    BENCH_WARMUP: z.coerce.number().int().min(1).default(5),
    BENCH_EMBED_DELAY_MS: z.coerce.number().int().min(0).default(10),
    BENCH_WRITES: z.coerce.number().int().min(1).default(500),
    BENCH_OUT: z.string().default('bench/results.json'),
    /** `hnsw.ef_search` the service is configured with (`RECALL_HNSW_EF_SEARCH`). */
    RECALL_HNSW_EF_SEARCH: z.coerce.number().int().min(1).default(150),
  })
  .parse(process.env);

const QUERIES = [
  'What tea does the user like?',
  'Where did the user live in 1995?',
  'Does the user enjoy hiking?',
  'Which music does the user like?',
  'Where does the user go cycling?',
  'What does the user bake every weekend?',
];

Logger.overrideLogger(['error']);
const app = await NestFactory.createApplicationContext(AppModule);
const database = app.get(Database);
const tenantId = `bench-${Date.now().toString()}`;
const hashing = new HashingEmbedder();

/** Inserts `size` distinct active memories for one subject straight into the projection, embedded. */
async function seed(subjectId: string, size: number): Promise<void> {
  const contents = recallCorpus(size, size);
  const now = new Date();
  for (let start = 0; start < size; start += 500) {
    const batch = contents.slice(start, start + 500);
    const vectors = await hashing.embed(batch);
    await database.db.insert(memories).values(
      batch.map((content, i) => ({
        id: randomUUID(),
        tenantId,
        subjectId,
        content,
        importance: 0.5,
        status: 'active' as const,
        supersededBy: null,
        contradicts: [],
        version: 1,
        createdAt: now,
        updatedAt: now,
        statedAt: now,
        embedding: vectors[i] ?? [],
        embeddingModel: hashing.model,
      })),
    );
  }
}

const TOP_K = 10;

async function countRows(): Promise<number> {
  const { rows } = await database.pool.query<{ n: string }>('SELECT count(*) AS n FROM memories');
  return Number(rows[0]?.n ?? 0);
}

/** The exact nearest memories: the uncast distance matches no HNSW index, so every row is read. */
async function exactNearest(subjectId: string, vector: number[]): Promise<Neighbour[]> {
  const { rows } = await database.pool.query<{ id: string; distance: string }>(
    `SELECT id, embedding <=> $1::vector AS distance FROM memories
     WHERE tenant_id = $2 AND subject_id = $3 AND status = 'active' AND embedding_model = $4
     ORDER BY distance, id LIMIT $5`,
    [`[${vector.join(',')}]`, tenantId, subjectId, hashing.model, TOP_K],
  );
  return rows.map((r) => ({ id: r.id, distance: Number(r.distance) }));
}

/** The index the service's recall query reads at this size, from Postgres's own plan. */
async function plannedIndex(subjectId: string, vector: number[]): Promise<string> {
  const query = {
    tenantId: TenantId(tenantId),
    subjectId: SubjectId(subjectId),
    model: hashing.model,
    vector,
    limit: CANDIDATE_POOL_MIN,
  };
  const { sql: text, params } = nearestSearch(database.db, query).toSQL();
  const client = await database.pool.connect();
  let plan: unknown;
  try {
    await client.query('BEGIN');
    await applyHnswSettings(drizzle({ client }), Math.max(env.RECALL_HNSW_EF_SEARCH, query.limit));
    plan = (await client.query(`EXPLAIN (FORMAT JSON) ${text}`, params)).rows[0];
    await client.query('COMMIT');
  } finally {
    client.release();
  }
  const names = [...JSON.stringify(plan).matchAll(/"Index Name":"([^"]+)"/g)].map((m) => m[1]);
  if (names.includes(hnswIndexName(hashing.model, hashing.dimensions))) return 'hnsw';
  return names.length > 0 ? `btree (${names.join(', ')})` : 'sequential scan';
}

/** How closely the service's approximate top-k matches the exact top-k, over every query. */
async function measureOverlap(subjectId: string) {
  const index = app.get(RecallIndex);
  const queries = overlapQueries(QUERIES);
  let ids = 0;
  let within = 0;
  for (const question of queries) {
    const [vector = []] = await hashing.embed([question]);
    const approximate = await index.nearest({
      tenantId: TenantId(tenantId),
      subjectId: SubjectId(subjectId),
      model: hashing.model,
      vector,
      limit: CANDIDATE_POOL_MIN,
    });
    const overlap = overlapAt(
      TOP_K,
      approximate.map((c) => ({ id: c.item.id, distance: 1 - c.cosine })),
      await exactNearest(subjectId, vector),
    );
    ids += overlap.ids;
    within += overlap.withinExactDistance;
  }
  const [probe = []] = await hashing.embed([QUERIES[0] ?? 'tea']);
  return {
    queries: queries.length,
    k: TOP_K,
    idOverlap: ids / queries.length,
    withinExactDistance: within / queries.length,
    plan: await plannedIndex(subjectId, probe),
  };
}

/** Each comparator the write policy can be configured with, on the bench's embedder. */
function comparators(): [string, FactComparator][] {
  return [
    ['lexical', new LexicalFactComparator()],
    ['embedding', new EmbeddingFactComparator(hashing)],
  ];
}

/** The app's ingestion pipeline with the given comparator in the write policy. */
function ingestWith(comparator: FactComparator): IngestConversation {
  const ids = app.get(IdGenerator);
  const policy = new ApplyPolicy(
    app.get(MemoryRepository),
    comparator,
    app.get(FactMerger),
    app.get(DecisionLedger),
    app.get(Clock),
    ids,
    app.get<PolicySettings>(POLICY_SETTINGS),
  );
  return new IngestConversation(app.get(FactExtractor), policy, ids);
}

try {
  const delayed = new DelayedEmbedder(hashing, env.BENCH_EMBED_DELAY_MS);
  const recall = new Recall(
    app.get(RecallIndex),
    delayed,
    app.get(Clock),
    app.get<ScoringSettings>(RECALL_SETTINGS),
  );

  const recallResults = [];
  for (const size of env.BENCH_SIZES.split(',').map(Number)) {
    const subjectId = `bench-${size}`;
    console.log(`seeding ${size} memories…`);
    // Loading first and building the graph afterwards is far faster than inserting into it.
    const hnsw = hnswIndexName(hashing.model, hashing.dimensions);
    await database.db.execute(sql.raw(`DROP INDEX IF EXISTS "${hnsw}"`));
    await seed(subjectId, size);
    const buildStart = process.hrtime.bigint();
    await app.get(AnnIndex).ensure(hashing.model, hashing.dimensions);
    const indexBuildMs = Number(process.hrtime.bigint() - buildStart) / 1e6;
    await database.db.execute(sql`ANALYZE memories`);
    const timing = await measure(
      (i) =>
        recall.execute({
          tenantId,
          subjectId,
          query: QUERIES[i % QUERIES.length] ?? 'tea',
          limit: 10,
        }),
      env.BENCH_RUNS,
      env.BENCH_WARMUP,
    );
    const ann = await measureOverlap(subjectId);
    recallResults.push({
      memories: size,
      index: ann.plan,
      efSearch: env.RECALL_HNSW_EF_SEARCH,
      rowsInTable: await countRows(),
      indexBuildMs,
      overlap: {
        queries: ann.queries,
        k: ann.k,
        ids: ann.idOverlap,
        withinExactDistance: ann.withinExactDistance,
      },
      limit: 10,
      embedDelayMs: env.BENCH_EMBED_DELAY_MS,
      totalP50Ms: timing.p50Ms,
      totalP95Ms: timing.p95Ms,
      overheadP50Ms: timing.p50Ms - env.BENCH_EMBED_DELAY_MS,
      overheadP95Ms: timing.p95Ms - env.BENCH_EMBED_DELAY_MS,
      runs: timing.runs,
      warmup: timing.warmup,
      samplesMs: timing.samplesMs,
    });
    console.log(
      `recall @ ${size}: p50 ${timing.p50Ms.toFixed(1)} ms, p95 ${timing.p95Ms.toFixed(1)} ms, ` +
        `${ann.plan}, top-${TOP_K.toString()} within exact distance ${(ann.withinExactDistance * 100).toFixed(1)}%`,
    );
  }

  const writeResults = [];
  for (const [name, comparator] of comparators()) {
    const ingest = ingestWith(comparator);
    const counts: Record<string, number> = {
      add: 0,
      update: 0,
      merge: 0,
      reject: 0,
      contradiction: 0,
    };
    const turns = writeWorkload(env.BENCH_WRITES, 7);
    const writeTiming = await measure(
      async (i) => {
        const content = turns[i % turns.length] ?? 'I like tea.';
        const { decisions } = await ingest.execute({
          tenantId,
          subjectId: `bench-writes-${name}`,
          turns: [{ role: 'user', content }],
        });
        for (const d of decisions) counts[d.kind] = (counts[d.kind] ?? 0) + 1;
      },
      env.BENCH_WRITES,
      0,
    );
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    writeResults.push({
      comparator: name,
      workload: `${env.BENCH_WRITES} single-turn conversations from src/bench/workload.ts (seed 7), heuristic extractor, ${name} comparator${name === 'embedding' ? ` on ${hashing.model}` : ''}`,
      decisions: total,
      shares: Object.fromEntries(
        Object.entries(counts).map(([k, n]) => [k, total === 0 ? 0 : n / total]),
      ),
      counts,
      p50Ms: writeTiming.p50Ms,
      p95Ms: writeTiming.p95Ms,
      runs: writeTiming.runs,
    });
  }

  const pgVersion = await database.db.execute<{ server_version: string }>(sql`SHOW server_version`);
  const buildMemory = await database.db.execute<{ maintenance_work_mem: string }>(
    sql`SHOW maintenance_work_mem`,
  );
  const commit = (() => {
    try {
      return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    } catch {
      return 'unknown';
    }
  })();
  const results = {
    meta: {
      commit,
      date: new Date().toISOString(),
      machine: `${cpus()[0]?.model ?? 'unknown cpu'} × ${cpus().length}`,
      node: process.version,
      postgres: pgVersion.rows[0]?.server_version ?? 'unknown',
      maintenanceWorkMem: buildMemory.rows[0]?.maintenance_work_mem ?? 'unknown',
      embedder: `${hashing.model} + fixed ${env.BENCH_EMBED_DELAY_MS} ms delay`,
    },
    recall: recallResults,
    writes: writeResults,
  };
  await mkdir(env.BENCH_OUT.split('/').slice(0, -1).join('/') || '.', { recursive: true });
  await writeFile(env.BENCH_OUT, `${JSON.stringify(results, null, 2)}\n`);
  console.log(
    JSON.stringify(
      {
        recall: recallResults.map((r) => ({ ...r, samplesMs: `${r.samplesMs.length} samples` })),
        writes: results.writes,
      },
      null,
      2,
    ),
  );
} finally {
  await app.close();
}
