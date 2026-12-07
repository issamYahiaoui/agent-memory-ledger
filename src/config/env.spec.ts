import { envSchema } from './env.js';

describe('envSchema', () => {
  const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db' };

  it('rate limits every key by default', () => {
    const env = envSchema.parse(base);
    expect(env.RATE_LIMIT_REQUESTS).toBe(120);
    expect(env.RATE_LIMIT_WINDOW_SECONDS).toBe(60);
  });

  it('refuses a rate limit of zero', () => {
    expect(envSchema.safeParse({ ...base, RATE_LIMIT_REQUESTS: '0' }).success).toBe(false);
  });
});
