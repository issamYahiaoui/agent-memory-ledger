import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

const ADMIN_KEY = `lk_${'admin-key-for-the-e2e-test'.padEnd(43, '0')}`;
const admin = { authorization: `Bearer ${ADMIN_KEY}` };
const bearer = (key: string) => ({ authorization: `Bearer ${key}` });

interface KeyBody {
  id: string;
  tenantId: string;
  name: string;
  prefix: string;
  createdAt: string;
  revokedAt: string | null;
  apiKey?: string;
}

/** Issuing, listing and revoking tenant keys over HTTP, behind the admin key. */
describe('admin key management (e2e)', () => {
  let app: INestApplication<App>;
  let keys: TenantKeys;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    process.env['ADMIN_API_KEY'] = ADMIN_KEY;
    delete process.env['LLM_API_KEY'];
    // Imported after the environment is set: ConfigModule validates it when AppModule loads.
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication<INestApplication<App>>());
    await app.init();
    keys = new TenantKeys(app);
  });

  beforeEach(async () => {
    await resetDatabase(app.get(Database));
    await keys.issue('acme');
  });

  afterAll(async () => {
    delete process.env['ADMIN_API_KEY'];
    await app.close();
  });

  it('issues a key that works for its tenant, shown once and never as a hash', async () => {
    const issued = await http()
      .post('/admin/keys')
      .set(admin)
      .send({ tenantId: 'globex', name: 'support agent' })
      .expect(201);
    const body = issued.body as KeyBody;
    expect(body).toMatchObject({ tenantId: 'globex', name: 'support agent', revokedAt: null });
    expect(body.apiKey).toMatch(/^lk_[A-Za-z0-9_-]{43}$/);
    expect(body.apiKey?.startsWith(body.prefix)).toBe(true);

    await http()
      .post('/memories')
      .set(bearer(body.apiKey ?? ''))
      .send({ subjectId: 'ada', content: 'Ada drinks green tea.', reason: 'told us' })
      .expect(201);
    const memories = await http()
      .get('/memories')
      .query({ subjectId: 'ada' })
      .set(bearer(body.apiKey ?? ''))
      .expect(200);
    expect(memories.body).toHaveLength(1);
    // The new key belongs to globex only: acme sees none of it.
    const acme = await http().get('/memories').query({ subjectId: 'ada' }).set(keys.as('acme'));
    expect(acme.body).toEqual([]);

    const listed = await http().get('/admin/keys').query({ tenantId: 'globex' }).set(admin);
    expect(listed.status).toBe(200);
    const rows = listed.body as KeyBody[];
    expect(rows.map((k) => k.id)).toEqual([body.id]);
    expect(rows[0]).not.toHaveProperty('apiKey');
    expect(JSON.stringify(rows)).not.toMatch(/[0-9a-f]{64}/);
  });

  it('lists every tenant without a filter, revoked keys included', async () => {
    const issued = await http().post('/admin/keys').set(admin).send({ tenantId: 'globex' });
    const { id } = issued.body as KeyBody;
    await http().post(`/admin/keys/${id}/revoke`).set(admin).expect(200);
    const listed = await http().get('/admin/keys').set(admin).expect(200);
    const rows = listed.body as KeyBody[];
    expect(rows.map((k) => k.tenantId).sort()).toEqual(['acme', 'globex']);
    expect(rows.find((k) => k.id === id)?.revokedAt).not.toBeNull();
    expect(rows.find((k) => k.tenantId === 'globex')?.name).toBe('api');
  });

  it('revokes a key: it gets 401 from then on, and other keys keep working', async () => {
    const issued = await http().post('/admin/keys').set(admin).send({ tenantId: 'acme' });
    const key = issued.body as KeyBody;
    await http()
      .get('/subjects')
      .set(bearer(key.apiKey ?? ''))
      .expect(200);

    const revoked = await http().post(`/admin/keys/${key.id}/revoke`).set(admin).expect(200);
    const revokedAt = (revoked.body as KeyBody).revokedAt;
    expect(revokedAt).not.toBeNull();

    await http()
      .get('/subjects')
      .set(bearer(key.apiKey ?? ''))
      .expect(401);
    await http()
      .post('/mcp')
      .set(bearer(key.apiKey ?? ''))
      .send({})
      .expect(401);
    await http().get('/subjects').set(keys.as('acme')).expect(200);

    // A second revoke changes nothing; an unknown id is 404, a malformed one 400.
    const again = await http().post(`/admin/keys/${key.id}/revoke`).set(admin).expect(200);
    expect((again.body as KeyBody).revokedAt).toBe(revokedAt);
    const unknown = await http()
      .post('/admin/keys/00000000-0000-4000-8000-0000000000ff/revoke')
      .set(admin)
      .expect(404);
    expect(unknown.body).toMatchObject({ error: 'api_key_not_found' });
    await http().post('/admin/keys/nope/revoke').set(admin).expect(400);
  });

  it('refuses a tenant key on admin routes with 403, and no key with 401', async () => {
    await http().get('/admin/keys').set(keys.as('acme')).expect(403);
    await http()
      .post('/admin/keys')
      .set(keys.as('acme'))
      .send({ tenantId: 'acme', name: 'escalate' })
      .expect(403);
    await http().get('/admin/keys').expect(401);
    await http()
      .get('/admin/keys')
      .set(bearer(`lk_${'q'.repeat(43)}`))
      .expect(401);
    const listed = await http().get('/admin/keys').set(admin).expect(200);
    expect(listed.body).toHaveLength(1);
  });

  it('does not accept the admin key on tenant routes', async () => {
    await http().get('/subjects').set(admin).expect(401);
  });

  it('validates the request body', async () => {
    await http().post('/admin/keys').set(admin).send({}).expect(400);
    await http().post('/admin/keys').set(admin).send({ tenantId: 'bad tenant' }).expect(400);
  });
});
