import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

/**
 * Acceptance: tenant isolation end to end. Two tenants write about the same subject id; neither
 * can read, recall, or learn anything about the other's memories and decisions.
 */
describe('tenant isolation and recall (e2e)', () => {
  let app: INestApplication<App>;
  let keys: TenantKeys;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    delete process.env['LLM_API_KEY'];
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication<INestApplication<App>>());
    await app.init();
    keys = new TenantKeys(app);
  });

  beforeEach(async () => {
    await resetDatabase(app.get(Database));
    await keys.issue('acme', 'globex');
  });

  afterAll(async () => {
    await app.close();
  });

  const remember = (tenant: string, content: string, importance = 0.6) =>
    http()
      .post('/memories')
      .set(keys.as(tenant))
      .send({ subjectId: 'user-1', content, importance, reason: 'stated by the user' })
      .expect(201)
      .then((r) => r.body as { id: string });

  const recall = (tenant: string, query: string) =>
    http()
      .post('/recall')
      .set(keys.as(tenant))
      .send({ subjectId: 'user-1', query, limit: 5 })
      .expect(200)
      .then(
        (r) =>
          r.body as {
            embedder: string;
            results: {
              memory: { id: string; content: string };
              score: number;
              breakdown: Record<string, { value: number; weight: number; contribution: number }>;
            }[];
          },
      );

  it('rejects requests without a valid API key', async () => {
    await http().get('/memories').query({ subjectId: 'user-1' }).expect(401);
    await http()
      .get('/memories')
      .query({ subjectId: 'user-1' })
      .set('authorization', `Bearer lk_${'x'.repeat(43)}`)
      .expect(401);
    await http().post('/recall').set('authorization', 'Basic abc').send({}).expect(401);
    await http().get('/health').expect(200);
  });

  it('recalls with a score breakdown that adds up', async () => {
    await remember('acme', 'Prefers green tea in the morning');
    await remember('acme', 'Works night shifts at the hospital');
    const { embedder, results } = await recall('acme', 'What tea does the user like?');
    expect(embedder).toBe('hashing-256');
    expect(results[0]?.memory.content).toBe('Prefers green tea in the morning');
    for (const r of results) {
      const { similarity, recency, importance } = r.breakdown;
      expect(r.score).toBeCloseTo(
        (similarity?.contribution ?? 0) +
          (recency?.contribution ?? 0) +
          (importance?.contribution ?? 0),
      );
    }
  });

  it('keeps every read path scoped to the calling tenant', async () => {
    const secret = await remember('acme', 'Prefers green tea in the morning');
    await http()
      .post('/conversations')
      .set(keys.as('acme'))
      .send({ subjectId: 'user-1', turns: [{ role: 'user', content: 'I live in Lisbon.' }] })
      .expect(201);
    await remember('globex', 'Drinks black coffee');

    // globex sees only its own memory, under the same subject id.
    const list = await http()
      .get('/memories')
      .query({ subjectId: 'user-1', includeInactive: 'true' })
      .set(keys.as('globex'))
      .expect(200);
    expect((list.body as { content: string }[]).map((m) => m.content)).toEqual([
      'Drinks black coffee',
    ]);
    await http().get(`/memories/${secret.id}`).set(keys.as('globex')).expect(404);
    await http().get(`/memories/${secret.id}/events`).set(keys.as('globex')).expect(404);

    const decisions = await http()
      .get('/decisions')
      .query({ subjectId: 'user-1' })
      .set(keys.as('globex'))
      .expect(200);
    expect(decisions.body).toEqual([]);

    const globexRecall = await recall('globex', 'tea in the morning');
    expect(globexRecall.results.map((r) => r.memory.content)).toEqual(['Drinks black coffee']);

    // acme still sees its own.
    const acmeRecall = await recall('acme', 'tea in the morning');
    expect(acmeRecall.results.map((r) => r.memory.id)).toContain(secret.id);
  });

  it('re-embeds a memory after the policy updates its content', async () => {
    await http()
      .post('/conversations')
      .set(keys.as('acme'))
      .send({ subjectId: 'user-1', turns: [{ role: 'user', content: 'I like green tea.' }] })
      .expect(201);
    await recall('acme', 'tea');
    await http()
      .post('/conversations')
      .set(keys.as('acme'))
      .send({
        subjectId: 'user-1',
        turns: [{ role: 'user', content: 'I like green tea with jasmine flowers.' }],
      })
      .expect(201);
    const { results } = await recall('acme', 'jasmine');
    expect(results[0]?.memory.content).toMatch(/jasmine/i);
    expect(results[0]?.breakdown['similarity']?.value).toBeGreaterThan(0);
  });

  it('rejects recall weights that are all zero', async () => {
    await http()
      .post('/recall')
      .set(keys.as('acme'))
      .send({
        subjectId: 'user-1',
        query: 'tea',
        weights: { similarity: 0, recency: 0, importance: 0 },
      })
      .expect(400);
  });
});
