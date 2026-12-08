import { Container, getContainer } from '@cloudflare/containers';
import { llmEnvVars, type LlmSettings } from './llm-env.js';

interface Env extends LlmSettings {
  LEDGER_API: DurableObjectNamespace<LedgerApi>;
  /** Neon Postgres (with pgvector); set with `wrangler secret put` by the deploy job. */
  DATABASE_URL: string;
  BOOTSTRAP_API_KEY: string;
  FORGET_CONFIRMATION_SECRET: string;
  /** Opens the key management routes; without it they refuse every request. */
  ADMIN_API_KEY?: string;
}

/**
 * The NestJS API in a container. By default no LLM key is set, so the deployed demo runs on the
 * heuristic extractor and the hashing embedder and spends no tokens. A key is passed on only with
 * a monthly budget and a rate limit (`llmEnvVars`).
 */
export class LedgerApi extends Container<Env> {
  defaultPort = 3000;
  sleepAfter = '10m';

  constructor(ctx: DurableObjectState<Record<string, never>>, env: Env) {
    super(ctx, env);
    this.envVars = {
      DATABASE_URL: env.DATABASE_URL,
      PORT: '3000',
      BOOTSTRAP_TENANT_ID: 'demo',
      BOOTSTRAP_API_KEY: env.BOOTSTRAP_API_KEY,
      FORGET_CONFIRMATION_SECRET: env.FORGET_CONFIRMATION_SECRET,
      ...(env.ADMIN_API_KEY === undefined ? {} : { ADMIN_API_KEY: env.ADMIN_API_KEY }),
      ...llmEnvVars(env),
    };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // One instance: the API is stateless, but a demo needs no more and stays within the free tier.
    return getContainer(env.LEDGER_API, 'primary').fetch(request);
  },
} satisfies ExportedHandler<Env>;
