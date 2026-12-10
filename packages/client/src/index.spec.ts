import { LedgerApiError, LedgerClient } from './index.js';

const memory = {
  id: '00000000-0000-4000-8000-000000000001',
  subjectId: 'user-1',
  content: 'Prefers green tea',
  importance: 0.5,
  status: 'active',
  supersededBy: null,
  contradicts: [],
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  statedAt: '2026-01-01T00:00:00.000Z',
};

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fn: typeof fetch = (url, init) => {
    calls.push({ url: url instanceof Request ? url.url : url.toString(), init });
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  };
  return {
    calls,
    fetch: fn,
    body: (i: number) => JSON.parse(calls[i]?.init?.body as string) as unknown,
  };
}

describe('LedgerClient', () => {
  it('sends the key and body, and validates the response', async () => {
    const f = fakeFetch(201, memory);
    const client = new LedgerClient({ baseUrl: 'http://ledger/', apiKey: 'lk_x', fetch: f.fetch });
    const created = await client.addMemory({ subjectId: 'user-1', content: 'x', reason: 'r' });
    expect(created.content).toBe('Prefers green tea');
    expect(f.calls[0]?.url).toBe('http://ledger/memories');
    expect(f.calls[0]?.init?.method).toBe('POST');
    expect(new Headers(f.calls[0]?.init?.headers).get('authorization')).toBe('Bearer lk_x');
    expect(f.body(0)).toEqual({
      subjectId: 'user-1',
      content: 'x',
      reason: 'r',
    });
  });

  it('builds query strings', async () => {
    const f = fakeFetch(200, [memory]);
    const client = new LedgerClient({ baseUrl: 'http://ledger', apiKey: 'k', fetch: f.fetch });
    await client.listMemories('user 1', { includeInactive: true });
    expect(f.calls[0]?.url).toBe('http://ledger/memories?subjectId=user+1&includeInactive=true');
  });

  it('turns an error response into a LedgerApiError', async () => {
    const f = fakeFetch(404, { statusCode: 404, error: 'memory_not_found', message: 'gone' });
    const client = new LedgerClient({ baseUrl: 'http://ledger', apiKey: 'k', fetch: f.fetch });
    await expect(client.getMemory('abc')).rejects.toMatchObject({
      name: 'LedgerApiError',
      status: 404,
      code: 'memory_not_found',
      message: 'gone',
    });
    await expect(client.getMemory('abc')).rejects.toBeInstanceOf(LedgerApiError);
  });

  it('refuses a response that breaks the contract', async () => {
    const f = fakeFetch(200, { ...memory, status: 'weird' });
    const client = new LedgerClient({ baseUrl: 'http://ledger', apiKey: 'k', fetch: f.fetch });
    await expect(client.getMemory('abc')).rejects.toThrow();
  });

  it('sends the confirmation token only when given', async () => {
    const f = fakeFetch(200, {
      status: 'forgotten',
      memory: { ...memory, status: 'forgotten', content: '' },
    });
    const client = new LedgerClient({ baseUrl: 'http://ledger', apiKey: 'k', fetch: f.fetch });
    await client.forget('id', 'asked');
    await client.forget('id', 'asked', 'tok');
    expect(f.body(0)).toEqual({ reason: 'asked' });
    expect(f.body(1)).toEqual({
      reason: 'asked',
      confirmationToken: 'tok',
    });
  });

  it('manages keys with the admin key', async () => {
    const key = {
      id: '00000000-0000-4000-8000-000000000002',
      tenantId: 'acme',
      name: 'agent',
      prefix: 'lk_abcdef',
      createdAt: '2026-01-01T00:00:00.000Z',
      revokedAt: null,
    };
    const f = fakeFetch(200, { ...key, apiKey: 'lk_secret' });
    const client = new LedgerClient({
      baseUrl: 'http://ledger',
      apiKey: 'lk_admin',
      fetch: f.fetch,
    });
    expect((await client.issueKey({ tenantId: 'acme', name: 'agent' })).apiKey).toBe('lk_secret');
    expect(f.calls[0]?.url).toBe('http://ledger/admin/keys');
    expect(f.body(0)).toEqual({ tenantId: 'acme', name: 'agent' });

    const list = fakeFetch(200, [key]);
    const lister = new LedgerClient({ baseUrl: 'http://ledger', apiKey: 'k', fetch: list.fetch });
    expect(await lister.listKeys('acme')).toEqual([key]);
    await lister.listKeys();
    expect(list.calls.map((c) => c.url)).toEqual([
      'http://ledger/admin/keys?tenantId=acme',
      'http://ledger/admin/keys',
    ]);

    const revoked = { ...key, revokedAt: '2026-01-02T00:00:00.000Z' };
    const rev = fakeFetch(200, revoked);
    const revoker = new LedgerClient({ baseUrl: 'http://ledger', apiKey: 'k', fetch: rev.fetch });
    expect((await revoker.revokeKey(key.id)).revokedAt).toBe(revoked.revokedAt);
    expect(rev.calls[0]?.url).toBe(`http://ledger/admin/keys/${key.id}/revoke`);
    expect(rev.calls[0]?.init?.method).toBe('POST');
  });
});
