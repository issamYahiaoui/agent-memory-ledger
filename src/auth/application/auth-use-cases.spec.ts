import { FixedClock, SequentialIds } from '../../memories/testing/fixtures.js';
import {
  InMemoryApiKeyStore,
  SequentialRandomSource,
} from '../adapters/in-memory-api-key.store.js';
import { hashApiKey } from '../domain/api-key.js';
import {
  AuthenticateAdmin,
  AuthenticateApiKey,
  IssueApiKey,
  ListApiKeys,
  RegisterApiKey,
  RevokeApiKey,
} from './auth-use-cases.js';
import { ApiKeyNotFoundError, ForbiddenError, UnauthenticatedError } from './ports.js';

const ADMIN_KEY = `lk_${'z'.repeat(43)}`;

describe('API key use cases', () => {
  const setup = () => {
    const store = new InMemoryApiKeyStore();
    const clock = new FixedClock();
    const ids = new SequentialIds();
    return {
      store,
      issue: new IssueApiKey(store, new SequentialRandomSource(), clock, ids),
      register: new RegisterApiKey(store, clock, ids),
      authenticate: new AuthenticateApiKey(store),
      list: new ListApiKeys(store),
      revoke: new RevokeApiKey(store, clock),
      admin: new AuthenticateAdmin(store, hashApiKey(ADMIN_KEY)),
    };
  };

  it('authenticates an issued key as its tenant and stores only the hash', async () => {
    const { store, issue, authenticate } = setup();
    const acme = await issue.execute('acme', 'ci');
    const globex = await issue.execute('globex', 'ci');
    expect(await authenticate.execute(acme.apiKey)).toBe('acme');
    expect(await authenticate.execute(globex.apiKey)).toBe('globex');
    expect(JSON.stringify(store.records)).not.toContain(acme.apiKey);
  });

  it('rejects missing, malformed and unknown keys', async () => {
    const { authenticate } = setup();
    await expect(authenticate.execute(undefined)).rejects.toThrow(UnauthenticatedError);
    await expect(authenticate.execute('nope')).rejects.toThrow(UnauthenticatedError);
    await expect(authenticate.execute(`lk_${'A'.repeat(43)}`)).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('registers a configured key once, however often it runs', async () => {
    const { store, register, authenticate } = setup();
    const key = `lk_${'b'.repeat(43)}`;
    await register.execute('demo', key, 'bootstrap');
    await register.execute('demo', key, 'bootstrap');
    expect(store.records).toHaveLength(1);
    expect(await authenticate.execute(key)).toBe('demo');
  });

  it('refuses a key for an invalid tenant id', async () => {
    const { issue } = setup();
    await expect(issue.execute('bad tenant', 'x')).rejects.toThrow();
  });

  it('lists keys per tenant without changing them', async () => {
    const { issue, list } = setup();
    const first = await issue.execute('acme', 'agent');
    await issue.execute('globex', 'agent');
    const second = await issue.execute('acme', 'inspector');
    const acme = await list.execute('acme');
    expect(acme.map((k) => k.id)).toEqual([first.id, second.id]);
    expect(acme.map((k) => k.name)).toEqual(['agent', 'inspector']);
    expect(acme.every((k) => k.revokedAt === null)).toBe(true);
    expect(await list.execute()).toHaveLength(3);
  });

  it('revokes a key: it stops authenticating, and a second revoke keeps the first time', async () => {
    const { issue, revoke, authenticate } = setup();
    const key = await issue.execute('acme', 'agent');
    const other = await issue.execute('acme', 'other');
    const revoked = await revoke.execute(key.id);
    expect(revoked.revokedAt).toBeInstanceOf(Date);
    await expect(authenticate.execute(key.apiKey)).rejects.toThrow(UnauthenticatedError);
    expect(await authenticate.execute(other.apiKey)).toBe('acme');
    expect((await revoke.execute(key.id)).revokedAt).toEqual(revoked.revokedAt);
  });

  it('refuses to revoke an unknown key', async () => {
    const { revoke } = setup();
    await expect(revoke.execute('00000000-0000-4000-8000-0000000000ff')).rejects.toThrow(
      ApiKeyNotFoundError,
    );
  });

  it('accepts only the admin key on admin routes, and refuses a tenant key as forbidden', async () => {
    const { issue, admin, revoke } = setup();
    await expect(admin.execute(ADMIN_KEY)).resolves.toBeUndefined();
    const tenant = await issue.execute('acme', 'agent');
    await expect(admin.execute(tenant.apiKey)).rejects.toThrow(ForbiddenError);
    await revoke.execute(tenant.id);
    await expect(admin.execute(tenant.apiKey)).rejects.toThrow(UnauthenticatedError);
    await expect(admin.execute(undefined)).rejects.toThrow(UnauthenticatedError);
    await expect(admin.execute('admin')).rejects.toThrow(UnauthenticatedError);
    await expect(admin.execute(`lk_${'y'.repeat(43)}`)).rejects.toThrow(UnauthenticatedError);
  });

  it('refuses every key when no admin key is configured', async () => {
    const { store, issue } = setup();
    const off = new AuthenticateAdmin(store, null);
    await expect(off.execute(ADMIN_KEY)).rejects.toThrow(UnauthenticatedError);
    const tenant = await issue.execute('acme', 'agent');
    await expect(off.execute(tenant.apiKey)).rejects.toThrow(ForbiddenError);
  });

  it('does not let the admin key act as a tenant key', async () => {
    const { authenticate } = setup();
    await expect(authenticate.execute(ADMIN_KEY)).rejects.toThrow(UnauthenticatedError);
  });
});
