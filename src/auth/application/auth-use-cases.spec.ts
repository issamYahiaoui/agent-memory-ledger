import { FixedClock, SequentialIds } from '../../memories/testing/fixtures.js';
import {
  InMemoryApiKeyStore,
  SequentialRandomSource,
} from '../adapters/in-memory-api-key.store.js';
import { AuthenticateApiKey, IssueApiKey, RegisterApiKey } from './auth-use-cases.js';
import { UnauthenticatedError } from './ports.js';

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
});
