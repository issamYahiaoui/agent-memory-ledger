import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { LedgerApiError, LedgerClient } from '../packages/client/src/index.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

/** Contract test: every client method against the real API; the client validates each response. */
describe('typed client (e2e)', () => {
  let app: INestApplication;
  let keys: TenantKeys;
  let baseUrl: string;

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    delete process.env['LLM_API_KEY'];
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as { address(): AddressInfo };
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    keys = new TenantKeys(app);
  });

  beforeEach(async () => {
    await resetDatabase(app.get(Database));
    await keys.issue('acme');
  });

  afterAll(async () => {
    await app.close();
  });

  const client = () =>
    new LedgerClient({ baseUrl, apiKey: keys.as('acme').authorization.slice('Bearer '.length) });

  it('covers the whole API surface', async () => {
    const ledger = client();
    expect(await ledger.health()).toEqual({ status: 'ok' });

    const ingest = await ledger.ingestConversation('user-1', [
      { role: 'user', content: 'I like green tea in the morning.' },
    ]);
    expect(ingest.decisions.map((d) => d.kind)).toEqual(['add']);
    const added = await ledger.addMemory({
      subjectId: 'user-1',
      content: 'Works night shifts',
      importance: 0.4,
      reason: 'stated by the user',
    });

    expect((await ledger.listMemories('user-1')).map((m) => m.id)).toContain(added.id);
    expect((await ledger.getMemory(added.id)).content).toBe('Works night shifts');
    expect((await ledger.memoryEvents(added.id))[0]?.type).toBe('MemoryAdded');
    expect(await ledger.decisions('user-1')).toHaveLength(1);
    expect(await ledger.subjects()).toEqual([
      expect.objectContaining({ subjectId: 'user-1', activeMemories: 2, totalMemories: 2 }),
    ]);

    const recall = await ledger.recall({ subjectId: 'user-1', query: 'green tea', limit: 2 });
    expect(recall.results[0]?.memory.content).toMatch(/green tea/i);
    expect(recall.results[0]?.breakdown.similarity.weight).toBe(0.6);

    const preview = await ledger.forget(added.id, 'user asked');
    if (preview.status !== 'confirmation_required') throw new Error('expected a preview');
    const done = await ledger.forget(added.id, 'user asked', preview.confirmationToken);
    expect(done.status).toBe('forgotten');
    expect(
      (await ledger.listMemories('user-1', { includeInactive: true })).find(
        (m) => m.id === added.id,
      )?.status,
    ).toBe('forgotten');
  });

  it('raises LedgerApiError with the server code', async () => {
    await expect(client().getMemory('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({
      status: 404,
      code: 'memory_not_found',
    });
    const anonymous = new LedgerClient({ baseUrl, apiKey: 'nope' });
    await expect(anonymous.listMemories('user-1')).rejects.toBeInstanceOf(LedgerApiError);
  });
});
