import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

/** Each API key gets RATE_LIMIT_REQUESTS requests per window, across every route. */
describe('rate limit per API key (e2e)', () => {
  let app: INestApplication<App>;
  let keys: TenantKeys;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    process.env['RATE_LIMIT_REQUESTS'] = '3';
    process.env['RATE_LIMIT_WINDOW_SECONDS'] = '60';
    delete process.env['LLM_API_KEY'];
    // Imported after the environment is set: ConfigModule validates it when AppModule loads.
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication<INestApplication<App>>());
    await app.init();
    keys = new TenantKeys(app);
    await resetDatabase(app.get(Database));
    await keys.issue('acme', 'globex');
  });

  afterAll(async () => {
    delete process.env['RATE_LIMIT_REQUESTS'];
    delete process.env['RATE_LIMIT_WINDOW_SECONDS'];
    await app.close();
  });

  it('answers 429 with Retry-After once a key has used its window, on any route', async () => {
    const first = await http()
      .get('/memories')
      .query({ subjectId: 'u' })
      .set(keys.as('acme'))
      .expect(200);
    expect(first.headers['x-ratelimit-limit']).toBe('3');
    expect(first.headers['x-ratelimit-remaining']).toBe('2');
    await http().get('/subjects').set(keys.as('acme')).expect(200);
    await http()
      .post('/recall')
      .set(keys.as('acme'))
      .send({ subjectId: 'u', query: 'tea' })
      .expect(200);

    const refused = await http()
      .get('/memories')
      .query({ subjectId: 'u' })
      .set(keys.as('acme'))
      .expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);

    // Another key, from the same client, has its own window.
    await http().get('/memories').query({ subjectId: 'u' }).set(keys.as('globex')).expect(200);
    // Health checks are never limited.
    for (let i = 0; i < 5; i++) await http().get('/health').expect(200);
  });
});
