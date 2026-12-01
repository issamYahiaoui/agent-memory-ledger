import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/shared/prisma.service.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';

describe('memories API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication<INestApplication<App>>());
    await app.init();
  });

  beforeEach(async () => {
    await resetDatabase(app.get(PrismaService));
  });

  afterAll(async () => {
    await app.close();
  });

  const remember = (tenant: string, content: string) =>
    request(app.getHttpServer())
      .post('/memories')
      .set('x-tenant-id', tenant)
      .send({ subjectId: 'user-1', content, importance: 0.8, reason: 'user stated it' });

  it('records a memory, lists it and shows its ledger entry', async () => {
    const created = await remember('acme', 'Prefers metric units').expect(201);
    const id = (created.body as { id: string }).id;
    expect(created.body).toMatchObject({
      content: 'Prefers metric units',
      status: 'active',
      version: 1,
    });

    const list = await request(app.getHttpServer())
      .get('/memories')
      .query({ subjectId: 'user-1' })
      .set('x-tenant-id', 'acme')
      .expect(200);
    expect(list.body).toEqual([created.body]);

    await request(app.getHttpServer())
      .get(`/memories/${id}`)
      .set('x-tenant-id', 'acme')
      .expect(200);

    const events = await request(app.getHttpServer())
      .get(`/memories/${id}/events`)
      .set('x-tenant-id', 'acme')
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

    await request(app.getHttpServer())
      .get(`/memories/${id}`)
      .set('x-tenant-id', 'globex')
      .expect(404);
    const list = await request(app.getHttpServer())
      .get('/memories')
      .query({ subjectId: 'user-1' })
      .set('x-tenant-id', 'globex')
      .expect(200);
    expect(list.body).toEqual([]);
  });

  it('rejects invalid input with 400', async () => {
    await request(app.getHttpServer())
      .post('/memories')
      .set('x-tenant-id', 'acme')
      .send({ subjectId: 'user-1', content: 'x', importance: 3, reason: 'r' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/memories')
      .send({ subjectId: 'user-1', content: 'x', reason: 'r' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/memories')
      .set('x-tenant-id', 'bad tenant')
      .send({ subjectId: 'user-1', content: 'x', reason: 'r' })
      .expect(400);
    await request(app.getHttpServer())
      .get('/memories/not-a-uuid')
      .set('x-tenant-id', 'acme')
      .expect(400);
  });

  it('reports health', async () => {
    await request(app.getHttpServer()).get('/health').expect(200, { status: 'ok' });
  });
});
