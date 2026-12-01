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
    POLICY_MIN_IMPORTANCE: z.coerce.number().min(0).max(1).default(0.2),
  })
  .refine((env) => env.LLM_API_KEY === undefined || env.LLM_MODEL !== undefined, {
    error: 'LLM_MODEL is required when LLM_API_KEY is set',
    path: ['LLM_MODEL'],
  });

export type Env = z.infer<typeof envSchema>;
