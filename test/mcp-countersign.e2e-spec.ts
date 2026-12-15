import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { AddressInfo } from 'node:net';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

interface ToolResult {
  isError?: boolean;
  content?: { type: string; text?: string }[];
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- a typed cast helper for test readability
const json = <T>(result: unknown): T => {
  const text = (result as ToolResult).content?.find((c) => c.type === 'text')?.text;
  if (text === undefined) throw new Error(`no text content in ${JSON.stringify(result)}`);
  return JSON.parse(text) as T;
};

/** Rewrites the payload of a Countersign token and keeps its signature. */
const alter = (token: string, change: (payload: Record<string, unknown>) => void): string => {
  const [prefix, body, signature] = token.split('.') as [string, string, string];
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >;
  change(payload);
  return `${prefix}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${signature}`;
};

/** FORGET_CONFIRMATION=countersign: forget over MCP with single-use Countersign tokens. */
describe('MCP forget with Countersign tokens (e2e)', () => {
  let app: INestApplication;
  let keys: TenantKeys;
  let url: URL;

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    process.env['FORGET_CONFIRMATION'] = 'countersign';
    process.env['COUNTERSIGN_KEYS'] = JSON.stringify([
      { kid: 'e2e', alg: 'HS256', secret: Buffer.alloc(32, 5).toString('base64url'), active: true },
    ]);
    delete process.env['LLM_API_KEY'];
    // Imported after the environment is set: ConfigModule validates it when AppModule loads.
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
    url = new URL(`http://127.0.0.1:${port}/mcp`);
    keys = new TenantKeys(app);
    await resetDatabase(app.get(Database));
    await keys.issue('acme');
  });

  afterAll(async () => {
    delete process.env['FORGET_CONFIRMATION'];
    delete process.env['COUNTERSIGN_KEYS'];
    await app.close();
  });

  it('forgets with its token once, and refuses an altered or replayed one', async () => {
    const client = new Client({ name: 'e2e', version: '0.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(url, { requestInit: { headers: keys.as('acme') } }),
    );
    const call = (name: string, args: Record<string, unknown>) =>
      client.callTool({ name, arguments: args });
    const remember = async (content: string) =>
      json<{ memoryIds: string[] }>(await call('remember', { subjectId: 'user-1', content }))
        .memoryIds[0]!;
    const tea = await remember('Prefers green tea');
    const city = await remember('Lives in Lyon');

    const preview = json<{ status: string; confirmationToken: string; expiresAt: string }>(
      await call('forget', { memoryId: tea, reason: 'user asked' }),
    );
    expect(preview.status).toBe('confirmation_required');
    expect(preview.confirmationToken).toMatch(/^ctsg1\./);
    const payload = JSON.parse(
      Buffer.from(preview.confirmationToken.split('.')[1]!, 'base64url').toString('utf8'),
    ) as { exp: number; call: unknown };
    expect(payload.call).toEqual({
      name: 'forget',
      arguments: { tenantId: 'acme', memoryId: tea, version: 1 },
    });
    expect(payload.exp * 1000).toBe(Date.parse(preview.expiresAt));

    // The same signature over another memory's id: refused, and that memory stays.
    const altered = alter(preview.confirmationToken, (p) => {
      (p['call'] as { arguments: Record<string, unknown> }).arguments['memoryId'] = city;
    });
    const refused = (await call('forget', {
      memoryId: city,
      reason: 'user asked',
      confirmationToken: altered,
    })) as ToolResult;
    expect(refused.isError).toBe(true);
    expect(refused.content?.[0]?.text).toMatch(/confirmation token is invalid/);
    // A token meant for one memory does not confirm another.
    const misused = (await call('forget', {
      memoryId: city,
      reason: 'user asked',
      confirmationToken: preview.confirmationToken,
    })) as ToolResult;
    expect(misused.isError).toBe(true);

    const done = json<{ status: string }>(
      await call('forget', {
        memoryId: tea,
        reason: 'user asked',
        confirmationToken: preview.confirmationToken,
      }),
    );
    expect(done.status).toBe('forgotten');
    const spent = await app
      .get(Database)
      .pool.query<{ count: string }>('SELECT count(*) FROM countersign_spent_tokens');
    expect(spent.rows[0]?.count).toBe('1');

    const replayed = (await call('forget', {
      memoryId: tea,
      reason: 'user asked',
      confirmationToken: preview.confirmationToken,
    })) as ToolResult;
    expect(replayed.isError).toBe(true);

    const recalled = json<{ results: { memory: { id: string } }[] }>(
      await call('recall', { subjectId: 'user-1', query: 'Lyon tea' }),
    );
    expect(recalled.results.map((r) => r.memory.id)).toEqual([city]);
    await client.close();
  });
});
