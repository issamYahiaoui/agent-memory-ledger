import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

/** POLICY_COMPARATOR=embedding wires the embedding comparator to the configured embedder. */
describe('embedding comparator (e2e)', () => {
  let app: INestApplication<App>;
  let keys: TenantKeys;

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    process.env['POLICY_COMPARATOR'] = 'embedding';
    delete process.env['LLM_API_KEY'];
    // Imported after the environment is set: ConfigModule validates it when AppModule loads.
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication<INestApplication<App>>());
    await app.init();
    keys = new TenantKeys(app);
    await resetDatabase(app.get(Database));
    await keys.issue('acme');
  });

  afterAll(async () => {
    delete process.env['POLICY_COMPARATOR'];
    await app.close();
  });

  it('records a moved city as a contradiction with the cosine in the decision inputs', async () => {
    const ingest = (content: string) =>
      request(app.getHttpServer())
        .post('/conversations')
        .set(keys.as('acme'))
        .send({ subjectId: 'user-1', turns: [{ role: 'user', content }] })
        .expect(201);

    await ingest('I live in Paris.');
    const moved = await ingest('I live in Lyon.');

    const [decision] = moved.body.decisions as {
      kind: string;
      reason: string;
      inputs: { comparisons: { similarity: number; relation: string }[] };
    }[];
    expect(decision?.kind).toBe('contradiction');
    expect(decision?.inputs.comparisons).toEqual([
      expect.objectContaining({ relation: 'contradiction', similarity: expect.any(Number) }),
    ]);
  });
});
