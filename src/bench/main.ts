// `make bench`: recall latency at 10k and 100k memories and the share of each write decision
// for each comparator.
// Needs DATABASE_URL (a migrated Postgres with pgvector). Writes bench/results.json.
import 'reflect-metadata';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { AppModule } from '../app.module.js';
import { IngestConversation } from '../extraction/application/ingest-conversation.js';
import { FactExtractor } from '../extraction/application/ports.js';
import { Clock, IdGenerator, MemoryRepository } from '../memories/application/ports.js';
import { EmbeddingFactComparator } from '../policy/adapters/embedding-fact.comparator.js';
import { LexicalFactComparator } from '../policy/adapters/lexical-fact.comparator.js';
import { ApplyPolicy } from '../policy/application/apply-policy.js';
import {
  DecisionLedger,
  FactComparator,
  POLICY_SETTINGS,
  type PolicySettings,
} from '../policy/application/ports.js';
import { HashingEmbedder } from '../retrieval/adapters/hashing.embedder.js';
import {
  RECALL_SETTINGS,
  RecallIndex,
  type ScoringSettings,
} from '../retrieval/application/ports.js';
import { Recall } from '../retrieval/application/recall.js';
import { Database } from '../shared/database/database.js';
import { memories } from '../shared/database/schema.js';
import { DelayedEmbedder } from './delayed.embedder.js';
import { measure } from './timing.js';
import { writeWorkload } from './workload.js';

const env = z
  .object({
    BENCH_SIZES: z.string().default('10000,100000'),
    BENCH_RUNS: z.coerce.number().int().min(30).default(30),
    BENCH_WARMUP: z.coerce.number().int().min(1).default(5),
    BENCH_EMBED_DELAY_MS: z.coerce.number().int().min(0).default(10),
    BENCH_WRITES: z.coerce.number().int().min(1).default(500),
    BENCH_OUT: z.string().default('bench/results.json'),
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

/** Inserts `size` active memories for one subject straight into the projection, embedded. */
async function seed(subjectId: string, size: number): Promise<void> {
  const contents = writeWorkload(size, size);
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
        embedding: vectors[i] ?? [],
        embeddingModel: hashing.model,
      })),
    );
  }
  await database.db.execute(sql`ANALYZE memories`);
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
    await seed(subjectId, size);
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
    recallResults.push({
      memories: size,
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
      `recall @ ${size}: p50 ${timing.p50Ms.toFixed(1)} ms, p95 ${timing.p95Ms.toFixed(1)} ms`,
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
