/** What the deploy job may hand the Worker for a real model provider; every value is optional. */
export interface LlmSettings {
  LLM_API_KEY?: string;
  LLM_BASE_URL?: string;
  LLM_MODEL?: string;
  LLM_PRICE_INPUT?: string;
  LLM_PRICE_OUTPUT?: string;
  LLM_MONTHLY_BUDGET_USD?: string;
  RATE_LIMIT_REQUESTS?: string;
  RATE_LIMIT_WINDOW_SECONDS?: string;
}

const REQUIRED_WITH_KEY = [
  'LLM_API_KEY',
  'LLM_MODEL',
  'LLM_PRICE_INPUT',
  'LLM_PRICE_OUTPUT',
  'LLM_MONTHLY_BUDGET_USD',
  'RATE_LIMIT_REQUESTS',
] as const satisfies readonly (keyof LlmSettings)[];

const present = (value: string | undefined): value is string =>
  value !== undefined && value.trim() !== '';

/**
 * The container environment for model calls. A provider key reaches the API only together with a
 * model, its prices, a monthly budget and an explicit rate limit; with any of them missing the
 * demo runs on the heuristic extractor and the hashing embedder and spends nothing.
 */
export function llmEnvVars(settings: LlmSettings): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const name of ['RATE_LIMIT_REQUESTS', 'RATE_LIMIT_WINDOW_SECONDS'] as const) {
    const value = settings[name];
    if (present(value)) vars[name] = value;
  }
  if (!REQUIRED_WITH_KEY.every((name) => present(settings[name]))) {
    return vars;
  }
  for (const name of [...REQUIRED_WITH_KEY, 'LLM_BASE_URL'] as const) {
    const value = settings[name];
    if (present(value)) vars[name] = value;
  }
  return vars;
}
