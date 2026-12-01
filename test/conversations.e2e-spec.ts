import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

/** Conversation in, decisions out, on the heuristic extractor (no LLM key is set). */
describe('conversations and decisions API (e2e)', () => {
  let app: INestApplication<App>;
  let keys: TenantKeys;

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

  const ingest = (tenant: string, ...userTurns: string[]) =>
    request(app.getHttpServer())
      .post('/conversations')
      .set(keys.as(tenant))
      .send({
        subjectId: 'user-1',
        turns: userTurns.map((content) => ({ role: 'user', content })),
      });

  const decisions = (tenant: string) =>
    request(app.getHttpServer())
      .get('/decisions')
      .query({ subjectId: 'user-1' })
      .set(keys.as(tenant));

  it('extracts facts, applies the policy and exposes the decision ledger', async () => {
    const first = await ingest('acme', 'I like green tea.', 'I have a dog named Rex.').expect(201);
    const second = await ingest(
      'acme',
      'I like green tea in the morning. My dog Rex is a beagle. I like green tea in the morning!',
    ).expect(201);

    type Decision = { kind: string; reason: string; affectedMemoryIds: string[] };
    const kinds = (res: { body: { decisions: Decision[] } }) =>
      res.body.decisions.map((d) => d.kind);
    expect(kinds(first)).toEqual(['add', 'add']);
    expect(kinds(second)).toEqual(['update', 'merge', 'reject']);

    const ledger = await decisions('acme').expect(200);
    expect((ledger.body as Decision[]).map((d) => d.kind)).toEqual([
      'add',
      'add',
      'update',
      'merge',
      'reject',
    ]);
    expect(ledger.body[4]).toMatchObject({
      reason: expect.stringMatching(/^duplicate of memory /),
      affectedMemoryIds: [],
      inputs: {
        candidate: { content: 'I like green tea in the morning', importance: 0.5 },
        comparisons: expect.arrayContaining([
          expect.objectContaining({ relation: 'duplicate', similarity: 1 }),
        ]),
      },
    });

    const memories = await request(app.getHttpServer())
      .get('/memories')
      .query({ subjectId: 'user-1' })
      .set(keys.as('acme'))
      .expect(200);
    expect((memories.body as { content: string }[]).map((m) => m.content).sort()).toEqual([
      'I have a dog named Rex; My dog Rex is a beagle',
      'I like green tea in the morning',
    ]);

    const updated = (ledger.body as Decision[])[2]!.affectedMemoryIds[0]!;
    const events = await request(app.getHttpServer())
      .get(`/memories/${updated}/events`)
      .set(keys.as('acme'))
      .expect(200);
    expect(events.body[1]).toMatchObject({
      type: 'MemoryUpdated',
      data: { provenance: { actor: 'policy', decisionId: ledger.body[2].decisionId } },
    });
  });

  it("keeps each tenant's decisions to itself", async () => {
    await ingest('acme', 'I like green tea.').expect(201);
    const other = await ingest('globex', 'I like green tea.').expect(201);
    expect(other.body.decisions[0]).toMatchObject({ kind: 'add', inputs: { comparisons: [] } });
    expect(await decisions('globex').expect(200)).toHaveProperty('body.length', 1);
  });

  it('validates the conversation body', async () => {
    await request(app.getHttpServer())
      .post('/conversations')
      .set(keys.as('acme'))
      .send({ subjectId: 'user-1', turns: [{ role: 'system', content: 'x' }] })
      .expect(400);
  });
});
