import { z } from 'zod';

/** Every setting the service reads, validated once at startup by `@nestjs/config`. */
export const envSchema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    /** Any OpenAI-compatible endpoint (contract C4): a provider, a gateway or llm-replay-proxy. */
    LLM_BASE_URL: z.url().default('https://api.openai.com/v1'),
    /** Without a key, extraction runs on the deterministic heuristic extractor. */
    LLM_API_KEY: z.string().min(1).optional(),
    LLM_MODEL: z.string().min(1).optional(),
    /** Embeddings use the same endpoint and key; without both, the hashing embedder is used. */
    EMBEDDING_MODEL: z.string().min(1).optional(),
    /**
     * Length of the embedding model's vectors. With it, recall on large subjects uses an HNSW
     * index for that model (up to 2,000 dimensions); without it, recall scans exactly.
     */
    EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().optional(),
    /** Optional prices in USD per million tokens, for the cost metric. */
    LLM_PRICE_INPUT: z.coerce.number().nonnegative().optional(),
    LLM_PRICE_OUTPUT: z.coerce.number().nonnegative().optional(),
    EMBEDDING_PRICE_INPUT: z.coerce.number().nonnegative().optional(),
    /**
     * Hard cap in USD on what model calls may cost per calendar month (UTC). Once it is spent,
     * extraction falls back to the heuristic extractor and paid embeddings are refused (503).
     */
    LLM_MONTHLY_BUDGET_USD: z.coerce.number().nonnegative().optional(),
    /** Requests each API key may make per window; over it, 429 with `Retry-After`. */
    RATE_LIMIT_REQUESTS: z.coerce.number().int().positive().default(120),
    RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
    POLICY_MIN_IMPORTANCE: z.coerce.number().min(0).max(1).default(0.2),
    /** How a candidate is related to stored memories: word overlap, or the configured embedder. */
    POLICY_COMPARATOR: z.enum(['lexical', 'embedding']).default('lexical'),
    /** Embedding comparator: cosine below this is unrelated, at or above the next a duplicate. */
    POLICY_RELATED_SIMILARITY: z.coerce.number().min(0).max(1).default(0.5),
    POLICY_DUPLICATE_SIMILARITY: z.coerce.number().min(0).max(1).default(0.85),
    /**
     * How a merge writes its statement: `join` puts the two side by side, `llm` rewrites them as
     * one through the configured model (needs `LLM_API_KEY`; joins once the budget is spent).
     */
    POLICY_MERGER: z.enum(['join', 'llm']).default('join'),
    /** Recall score = similarity, recency and importance, each times its weight. */
    RECALL_WEIGHT_SIMILARITY: z.coerce.number().min(0).max(1).default(0.6),
    RECALL_WEIGHT_RECENCY: z.coerce.number().min(0).max(1).default(0.2),
    RECALL_WEIGHT_IMPORTANCE: z.coerce.number().min(0).max(1).default(0.2),
    /**
     * `hnsw` creates an approximate nearest-neighbour index for the configured embedder at
     * startup; `none` leaves index management to the operator. Small subjects are always scanned
     * exactly: Postgres picks the index only where it is cheaper.
     */
    RECALL_VECTOR_INDEX: z.enum(['hnsw', 'none']).default('hnsw'),
    /** Candidates HNSW keeps per search: higher finds more of the exact nearest, more slowly. */
    RECALL_HNSW_EF_SEARCH: z.coerce.number().int().min(1).max(1000).default(150),
    /** Days after which a memory's recency factor has halved. */
    RECALL_HALF_LIFE_DAYS: z.coerce.number().positive().default(30),
    /** A key registered at startup for BOOTSTRAP_TENANT_ID (compose, demo deployments). */
    BOOTSTRAP_API_KEY: z
      .string()
      .regex(/^lk_[A-Za-z0-9_-]{43}$/, 'must be lk_ followed by 43 base64url characters')
      .optional(),
    BOOTSTRAP_TENANT_ID: z.string().min(1).default('demo'),
    /**
     * Opens the `/admin/keys` routes (issue, list, revoke tenant keys). Belongs to no tenant and
     * works on no other route. Without it, the admin routes refuse every request.
     */
    ADMIN_API_KEY: z
      .string()
      .regex(/^lk_[A-Za-z0-9_-]{43}$/, 'must be lk_ followed by 43 base64url characters')
      .optional(),
    /**
     * Signs forget confirmation tokens. Without it a random secret is drawn at startup: tokens
     * then do not survive a restart and are not shared between instances.
     */
    FORGET_CONFIRMATION_SECRET: z.string().min(32).optional(),
    /**
     * How forget tokens are made: `hmac` (stateless, the default) or `countersign` (tokens in the
     * `agent-tool-confirm` format, signed with COUNTERSIGN_KEYS and spent once in Postgres).
     */
    FORGET_CONFIRMATION: z.enum(['hmac', 'countersign']).default('hmac'),
    /**
     * Countersign key ring, as JSON: `[{ "kid", "alg": "HS256", "secret", "active": true }]`
     * (or `"alg": "EdDSA"` with a `seed` or `publicKey`). Checked in full at startup.
     */
    COUNTERSIGN_KEYS: z.string().min(1).optional(),
  })
  .refine((env) => env.LLM_API_KEY === undefined || env.LLM_MODEL !== undefined, {
    error: 'LLM_MODEL is required when LLM_API_KEY is set',
    path: ['LLM_MODEL'],
  })
  .refine(
    (env) =>
      env.LLM_MONTHLY_BUDGET_USD === undefined ||
      (env.LLM_PRICE_INPUT !== undefined && env.LLM_PRICE_OUTPUT !== undefined),
    {
      // A model without a price costs nothing to the budget, which would make the cap meaningless.
      error: 'LLM_PRICE_INPUT and LLM_PRICE_OUTPUT are required with LLM_MONTHLY_BUDGET_USD',
      path: ['LLM_MONTHLY_BUDGET_USD'],
    },
  )
  .refine(
    (env) =>
      env.LLM_MONTHLY_BUDGET_USD === undefined ||
      env.EMBEDDING_MODEL === undefined ||
      env.EMBEDDING_PRICE_INPUT !== undefined,
    {
      error: 'EMBEDDING_PRICE_INPUT is required with LLM_MONTHLY_BUDGET_USD and EMBEDDING_MODEL',
      path: ['EMBEDDING_PRICE_INPUT'],
    },
  )
  .refine((env) => env.ADMIN_API_KEY === undefined || env.ADMIN_API_KEY !== env.BOOTSTRAP_API_KEY, {
    // One key would then be both a tenant key and the admin key.
    error: 'ADMIN_API_KEY must differ from BOOTSTRAP_API_KEY',
    path: ['ADMIN_API_KEY'],
  })
  .refine((env) => env.POLICY_MERGER === 'join' || env.LLM_API_KEY !== undefined, {
    error: 'POLICY_MERGER=llm needs LLM_API_KEY',
    path: ['POLICY_MERGER'],
  })
  .refine((env) => env.FORGET_CONFIRMATION === 'hmac' || env.COUNTERSIGN_KEYS !== undefined, {
    error: 'FORGET_CONFIRMATION=countersign needs COUNTERSIGN_KEYS',
    path: ['COUNTERSIGN_KEYS'],
  })
  .refine((env) => env.POLICY_RELATED_SIMILARITY < env.POLICY_DUPLICATE_SIMILARITY, {
    error: 'POLICY_RELATED_SIMILARITY must be below POLICY_DUPLICATE_SIMILARITY',
    path: ['POLICY_DUPLICATE_SIMILARITY'],
  });

export type Env = z.infer<typeof envSchema>;
