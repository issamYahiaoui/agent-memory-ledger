import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { FakeModel, overrideModels } from '@nestjs/ai/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { SpendLedger } from '../src/budget/application/ports.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

const LLM_ENV: Record<string, string> = {
  LLM_API_KEY: 'test-key',
  LLM_MODEL: 'fake',
  // USD per million tokens: the fake model's default 10 input and 10 output tokens cost 0.0011.
  LLM_PRICE_INPUT: '10',
  LLM_PRICE_OUTPUT: '100',
  LLM_MONTHLY_BUDGET_USD: '0.001',
};

/**
 * With a real provider configured, LLM_MONTHLY_BUDGET_USD caps what extraction may spend per
 * month: the spend is kept in Postgres, and once it is used up `@nestjs/ai` refuses the call and
 * the heuristic extractor answers instead.
 */
describe('monthly model budget (e2e)', () => {
  let app: INestApplication<App>;
  let keys: TenantKeys;
  const model = new FakeModel(() => ({
    object: {
      facts: [{ content: 'Drinks green tea every morning', importance: 0.6, turnIndex: 0 }],
    },
  }));

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    Object.assign(process.env, LLM_ENV);
    // Imported after the environment is set: ConfigModule validates it when AppModule loads.
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await overrideModels(Test.createTestingModule({ imports: [AppModule] }), {
      default: model,
    }).compile();
    app = configureApp(moduleRef.createNestApplication<INestApplication<App>>());
    await app.init();
    keys = new TenantKeys(app);
    await resetDatabase(app.get(Database));
    await keys.issue('acme');
  });

  afterAll(async () => {
    for (const name of Object.keys(LLM_ENV)) Reflect.deleteProperty(process.env, name);
    await app.close();
  });

  const ingest = (content: string) =>
    request(app.getHttpServer())
      .post('/conversations')
      .set(keys.as('acme'))
      .send({ subjectId: 'user-1', turns: [{ role: 'user', content }] })
      .expect(201)
      .then((r) => r.body as { decisions: { kind: string }[] });

  it('stops calling the model once the month is spent and extracts heuristically', async () => {
    const first = await ingest('I drink green tea every morning.');
    expect(model.calls).toHaveLength(1);
    expect(first.decisions.map((d) => d.kind)).toEqual(['add']);

    const month = new Date().toISOString().slice(0, 7);
    expect(await app.get(SpendLedger).spent(month)).toBeCloseTo(0.0011, 10);

    const second = await ingest('I have a dog named Rex.');
    // Refused by the budget before it reached the model; the heuristic extractor answered.
    expect(model.calls).toHaveLength(1);
    expect(second.decisions.map((d) => d.kind)).toEqual(['add']);
  });
});
