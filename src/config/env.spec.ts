import { envSchema } from './env.js';

describe('envSchema', () => {
  const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db' };

  it('rate limits every key by default', () => {
    const env = envSchema.parse(base);
    expect(env.RATE_LIMIT_REQUESTS).toBe(120);
    expect(env.RATE_LIMIT_WINDOW_SECONDS).toBe(60);
    expect(env.LLM_MONTHLY_BUDGET_USD).toBeUndefined();
  });

  it('indexes vectors with HNSW by default and reads the embedding dimension', () => {
    const env = envSchema.parse(base);
    expect(env.RECALL_VECTOR_INDEX).toBe('hnsw');
    expect(env.RECALL_HNSW_EF_SEARCH).toBe(150);
    expect(env.EMBEDDING_DIMENSIONS).toBeUndefined();
    expect(envSchema.parse({ ...base, EMBEDDING_DIMENSIONS: '1536' }).EMBEDDING_DIMENSIONS).toBe(
      1536,
    );
    expect(envSchema.safeParse({ ...base, EMBEDDING_DIMENSIONS: '0' }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, RECALL_VECTOR_INDEX: 'ivfflat' }).success).toBe(false);
  });

  it('joins merged statements by default and rewrites them only with a model key', () => {
    expect(envSchema.parse(base).POLICY_MERGER).toBe('join');
    const withoutKey = envSchema.safeParse({ ...base, POLICY_MERGER: 'llm' });
    expect(withoutKey.error?.issues[0]?.path).toEqual(['POLICY_MERGER']);
    const withKey = { ...base, POLICY_MERGER: 'llm', LLM_API_KEY: 'k', LLM_MODEL: 'm' };
    expect(envSchema.parse(withKey).POLICY_MERGER).toBe('llm');
  });

  it('refuses a monthly budget without prices, which would count every call as free', () => {
    const result = envSchema.safeParse({ ...base, LLM_MONTHLY_BUDGET_USD: '5' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['LLM_MONTHLY_BUDGET_USD']);
  });

  it('refuses a monthly budget with an embedding model that has no price', () => {
    const result = envSchema.safeParse({
      ...base,
      LLM_MONTHLY_BUDGET_USD: '5',
      LLM_PRICE_INPUT: '0.15',
      LLM_PRICE_OUTPUT: '0.6',
      EMBEDDING_MODEL: 'text-embedding-3-small',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['EMBEDDING_PRICE_INPUT']);
  });

  it('accepts a priced budget', () => {
    const env = envSchema.parse({
      ...base,
      LLM_MONTHLY_BUDGET_USD: '5',
      LLM_PRICE_INPUT: '0.15',
      LLM_PRICE_OUTPUT: '0.6',
      RATE_LIMIT_REQUESTS: '30',
    });
    expect(env.LLM_MONTHLY_BUDGET_USD).toBe(5);
    expect(env.RATE_LIMIT_REQUESTS).toBe(30);
  });

  it('refuses a rate limit of zero', () => {
    expect(envSchema.safeParse({ ...base, RATE_LIMIT_REQUESTS: '0' }).success).toBe(false);
  });

  it('refuses an admin key equal to the bootstrap key, which would also be a tenant key', () => {
    const key = `lk_${'a'.repeat(43)}`;
    const result = envSchema.safeParse({ ...base, ADMIN_API_KEY: key, BOOTSTRAP_API_KEY: key });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['ADMIN_API_KEY']);
    expect(envSchema.safeParse({ ...base, ADMIN_API_KEY: 'admin' }).success).toBe(false);
  });

  it('keeps HMAC forget tokens by default and needs a key ring for Countersign', () => {
    expect(envSchema.parse(base).FORGET_CONFIRMATION).toBe('hmac');
    const withoutKeys = envSchema.safeParse({ ...base, FORGET_CONFIRMATION: 'countersign' });
    expect(withoutKeys.error?.issues[0]?.path).toEqual(['COUNTERSIGN_KEYS']);
    const keys = '[{"kid":"k1","alg":"HS256","secret":"x","active":true}]';
    expect(
      envSchema.parse({ ...base, FORGET_CONFIRMATION: 'countersign', COUNTERSIGN_KEYS: keys })
        .FORGET_CONFIRMATION,
    ).toBe('countersign');
    expect(envSchema.safeParse({ ...base, FORGET_CONFIRMATION: 'jwt' }).success).toBe(false);
  });
});
