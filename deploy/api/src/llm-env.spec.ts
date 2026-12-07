import { describe, expect, it } from 'vitest';
import { llmEnvVars, type LlmSettings } from './llm-env.js';

describe('llmEnvVars', () => {
  const complete: LlmSettings = {
    LLM_API_KEY: 'sk-test',
    LLM_BASE_URL: 'https://gateway.example/v1',
    LLM_MODEL: 'small-model',
    LLM_PRICE_INPUT: '0.15',
    LLM_PRICE_OUTPUT: '0.6',
    LLM_MONTHLY_BUDGET_USD: '5',
    RATE_LIMIT_REQUESTS: '30',
    RATE_LIMIT_WINDOW_SECONDS: '60',
  };

  it('passes the key with its model, prices, budget and rate limit when all are set', () => {
    expect(llmEnvVars(complete)).toEqual(complete);
  });

  it.each([
    'LLM_MONTHLY_BUDGET_USD',
    'RATE_LIMIT_REQUESTS',
    'LLM_PRICE_INPUT',
    'LLM_MODEL',
  ] as const)('never passes the key without %s', (missing) => {
    const vars = llmEnvVars({ ...complete, [missing]: undefined });
    expect(vars['LLM_API_KEY']).toBeUndefined();
    expect(vars['LLM_MONTHLY_BUDGET_USD']).toBeUndefined();
  });

  it('treats a blank value as missing', () => {
    expect(llmEnvVars({ ...complete, LLM_MONTHLY_BUDGET_USD: ' ' })['LLM_API_KEY']).toBeUndefined();
  });

  it('still passes a rate limit without a key', () => {
    expect(llmEnvVars({ RATE_LIMIT_REQUESTS: '30' })).toEqual({ RATE_LIMIT_REQUESTS: '30' });
    expect(llmEnvVars({})).toEqual({});
  });
});
