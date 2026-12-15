import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { connectMcpClient } from '@nestjs/mcp/testing';
import type { AddressInfo } from 'node:net';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Database } from '../src/shared/database/database.js';
import { resetDatabase, testDatabaseUrl } from './support/database.js';
import { TenantKeys } from './support/keys.js';

interface ToolResult {
  isError?: boolean;
  content?: { type: string; text?: string }[];
}

/** The JSON a tool returned as its text content; callers state the shape they expect. */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- a typed cast helper for test readability
const json = <T>(result: unknown): T => {
  const r = result as ToolResult;
  const text = r.content?.find((c) => c.type === 'text')?.text;
  if (text === undefined) throw new Error(`no text content in ${JSON.stringify(result)}`);
  return JSON.parse(text) as T;
};

/** Acceptance: the MCP tools are callable from a standard MCP client over Streamable HTTP. */
describe('MCP server (e2e)', () => {
  let app: INestApplication;
  let keys: TenantKeys;
  let url: URL;

  beforeAll(async () => {
    process.env['DATABASE_URL'] = testDatabaseUrl();
    delete process.env['LLM_API_KEY'];
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer() as { address(): AddressInfo };
    const { port } = server.address();
    url = new URL(`http://127.0.0.1:${port}/mcp`);
    keys = new TenantKeys(app);
  });

  beforeEach(async () => {
    await resetDatabase(app.get(Database));
    await keys.issue('acme', 'globex');
  });

  afterAll(async () => {
    await app.close();
  });

  const httpClient = async (tenant: string) => {
    const client = new Client({ name: 'e2e', version: '0.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(url, { requestInit: { headers: keys.as(tenant) } }),
    );
    return client;
  };

  it('lists the three tools with their annotations', async () => {
    const client = await httpClient('acme');
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['forget', 'recall', 'remember']);
    expect(tools.find((t) => t.name === 'forget')?.annotations?.destructiveHint).toBe(true);
    expect(tools.find((t) => t.name === 'recall')?.annotations?.readOnlyHint).toBe(true);
    await client.close();
  });

  it('remembers through the policy, recalls with a breakdown and forgets with confirmation', async () => {
    const client = await httpClient('acme');
    const call = (name: string, args: Record<string, unknown>) =>
      client.callTool({ name, arguments: args });

    const added = json<{ decision: string; memoryIds: string[] }>(
      await call('remember', {
        subjectId: 'user-1',
        content: 'Prefers green tea',
        importance: 0.7,
      }),
    );
    expect(added.decision).toBe('add');
    const duplicate = json<{ decision: string; reason: string }>(
      await call('remember', { subjectId: 'user-1', content: 'prefers green tea' }),
    );
    expect(duplicate.decision).toBe('reject');
    expect(duplicate.reason).toMatch(/duplicate/i);

    const recalled = json<{
      results: { memory: { id: string; content: string }; score: number; breakdown: object }[];
    }>(await call('recall', { subjectId: 'user-1', query: 'green tea' }));
    expect(recalled.results[0]?.memory.content).toBe('Prefers green tea');
    expect(recalled.results[0]?.breakdown).toHaveProperty('similarity.contribution');

    const memoryId = added.memoryIds[0]!;
    const preview = json<{ status: string; confirmationToken: string }>(
      await call('forget', { memoryId, reason: 'user asked' }),
    );
    expect(preview.status).toBe('confirmation_required');
    // Without FORGET_CONFIRMATION=countersign the default HMAC token is used.
    expect(preview.confirmationToken).toMatch(/^\d+\.[\w-]+$/);
    const bad = (await call('forget', {
      memoryId,
      reason: 'user asked',
      confirmationToken: '1.forged',
    })) as ToolResult;
    expect(bad.isError).toBe(true);
    expect(bad.content?.[0]?.text).toMatch(/confirmation token is invalid/);
    const done = json<{ status: string }>(
      await call('forget', {
        memoryId,
        reason: 'user asked',
        confirmationToken: preview.confirmationToken,
      }),
    );
    expect(done.status).toBe('forgotten');
    const after = json<{ results: unknown[] }>(
      await call('recall', { subjectId: 'user-1', query: 'tea' }),
    );
    expect(after.results).toEqual([]);
    await client.close();
  });

  it('remembers a fact with the time it was stated', async () => {
    const client = await httpClient('acme');
    const statedAt = '2026-01-15T08:30:00.000Z';
    const { tools } = await client.listTools();
    const remember = tools.find((t) => t.name === 'remember');
    expect(remember?.inputSchema.properties).toHaveProperty('statedAt');

    const added = json<{ decision: string }>(
      await client.callTool({
        name: 'remember',
        arguments: { subjectId: 'user-1', content: 'Moved to Lyon', statedAt },
      }),
    );
    expect(added.decision).toBe('add');
    const recalled = json<{ results: { memory: { statedAt: string } }[] }>(
      await client.callTool({ name: 'recall', arguments: { subjectId: 'user-1', query: 'Lyon' } }),
    );
    expect(recalled.results[0]?.memory.statedAt).toBe(statedAt);
    await client.close();
  });

  it('scopes tool calls to the key tenant', async () => {
    const acme = await httpClient('acme');
    await acme.callTool({
      name: 'remember',
      arguments: { subjectId: 'user-1', content: 'Prefers green tea' },
    });
    await acme.close();
    const globex = await httpClient('globex');
    const recalled = json<{ results: unknown[] }>(
      await globex.callTool({ name: 'recall', arguments: { subjectId: 'user-1', query: 'tea' } }),
    );
    expect(recalled.results).toEqual([]);
    await globex.close();
  });

  it('refuses the endpoint without a valid key', async () => {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    expect(response.status).toBe(401);

    // The in-memory client skips the route guard; the tool call is still refused.
    const client = await connectMcpClient(app);
    const result = (await client.callTool({
      name: 'recall',
      arguments: { subjectId: 'user-1', query: 'tea' },
    })) as ToolResult;
    expect(result.isError).toBe(true);
    await client.close();
  });
});
