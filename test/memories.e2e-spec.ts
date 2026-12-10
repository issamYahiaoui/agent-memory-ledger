import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

describe('memories API (e2e)', () => {
  let app: INestApplication<App>;
  let keys: TenantKeys;

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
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

  const remember = (tenant: string, content: string) =>
    request(app.getHttpServer())
      .post('/memories')
      .set(keys.as(tenant))
      .send({ subjectId: 'user-1', content, importance: 0.8, reason: 'user stated it' });

  it('records a memory, lists it and shows its ledger entry', async () => {
    const created = await remember('acme', 'Prefers metric units').expect(201);
    const id = (created.body as { id: string }).id;
    expect(created.body).toMatchObject({
      content: 'Prefers metric units',
      status: 'active',
      version: 1,
    });
    // Without a time, the fact counts as stated when it was written.
    expect(created.body.statedAt).toBe(created.body.createdAt);

    const list = await request(app.getHttpServer())
      .get('/memories')
      .query({ subjectId: 'user-1' })
      .set(keys.as('acme'))
      .expect(200);
    expect(list.body).toEqual([created.body]);

    await request(app.getHttpServer()).get(`/memories/${id}`).set(keys.as('acme')).expect(200);

    const events = await request(app.getHttpServer())
      .get(`/memories/${id}/events`)
      .set(keys.as('acme'))
      .expect(200);
    expect(events.body).toEqual([
      expect.objectContaining({
        type: 'MemoryAdded',
        sequence: 1,
        data: expect.objectContaining({
          provenance: { actor: 'api', reason: 'user stated it' },
        }) as unknown,
      }),
    ]);
  });

  it('keeps tenants apart', async () => {
    const created = await remember('acme', 'Works night shifts').expect(201);
    const id = (created.body as { id: string }).id;

    await request(app.getHttpServer()).get(`/memories/${id}`).set(keys.as('globex')).expect(404);
    const list = await request(app.getHttpServer())
      .get('/memories')
      .query({ subjectId: 'user-1' })
      .set(keys.as('globex'))
      .expect(200);
    expect(list.body).toEqual([]);
  });

  it('forgets a memory only with the confirmation token from its preview', async () => {
    const created = await remember('acme', 'Lives at 4 Elm Street').expect(201);
    const id = (created.body as { id: string }).id;
    const forget = (body: object, tenant = 'acme') =>
      request(app.getHttpServer())
        .post(`/memories/${id}/forget`)
        .set(keys.as(tenant))
        .send({ reason: 'user asked to forget', ...body });

    const preview = await forget({}).expect(200);
    expect(preview.body).toMatchObject({
      status: 'confirmation_required',
      memory: { content: 'Lives at 4 Elm Street', status: 'active' },
    });
    const token = (preview.body as { confirmationToken: string }).confirmationToken;

    await forget({ confirmationToken: 'not-a-token' }).expect(403);
    await forget({ confirmationToken: token }, 'globex').expect(404);
    const done = await forget({ confirmationToken: token }).expect(200);
    expect(done.body).toMatchObject({
      status: 'forgotten',
      memory: { status: 'forgotten', content: '' },
    });

    const events = await request(app.getHttpServer())
      .get(`/memories/${id}/events`)
      .set(keys.as('acme'))
      .expect(200);
    expect((events.body as { type: string }[]).map((e) => e.type)).toEqual([
      'MemoryAdded',
      'MemoryForgotten',
    ]);
  });

  it('records when a fact was stated, if the caller gives it', async () => {
    const statedAt = '2026-01-15T08:30:00.000Z';
    const created = await request(app.getHttpServer())
      .post('/memories')
      .set(keys.as('acme'))
      .send({ subjectId: 'user-1', content: 'Moved to Lyon', reason: 'imported', statedAt })
      .expect(201);
    expect(created.body).toMatchObject({ statedAt });
    const events = await request(app.getHttpServer())
      .get(`/memories/${(created.body as { id: string }).id}/events`)
      .set(keys.as('acme'))
      .expect(200);
    expect(events.body[0]).toMatchObject({ data: { statedAt } });

    await request(app.getHttpServer())
      .post('/memories')
      .set(keys.as('acme'))
      .send({ subjectId: 'user-1', content: 'x', reason: 'r', statedAt: '15/01/2026' })
      .expect(400);
  });

  it('rejects invalid input with 400', async () => {
    await request(app.getHttpServer())
      .post('/memories')
      .set(keys.as('acme'))
      .send({ subjectId: 'user-1', content: 'x', importance: 3, reason: 'r' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/memories')
      .set(keys.as('acme'))
      .send({ subjectId: 'bad subject', content: 'x', reason: 'r' })
      .expect(400);
    await request(app.getHttpServer()).get('/memories/not-a-uuid').set(keys.as('acme')).expect(400);
  });

  it('reports health', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
  });
});
