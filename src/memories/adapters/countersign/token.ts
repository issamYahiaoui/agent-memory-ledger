import { z } from 'zod';
import type { CountersignKeyRing } from './key-ring.js';

/**
 * The Countersign token format (`agent-tool-confirm`), version 1:
 * `ctsg1.<base64url canonical JSON payload>.<base64url signature>`, where the signature covers the
 * ASCII bytes `ctsg1.<payload>`. Implemented here rather than imported so the service keeps its
 * own dependencies; the format is pinned by Countersign's cross-language test vectors, which the
 * tests run unchanged.
 */
export const TOKEN_PREFIX = 'ctsg1';
const MAX_TOKEN_LENGTH = 64 * 1024;
const MAX_DEPTH = 32;

export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

/** Why a token was refused, with Countersign's error codes. */
export type TokenRefusal =
  'malformed' | 'unknown_key' | 'bad_signature' | 'expired' | 'wrong_audience';

const callSchema = z.strictObject({
  name: z.string().regex(/^[A-Za-z0-9_.:-]{1,128}$/),
  arguments: z.record(z.string(), z.json()),
});

const payloadSchema = z.strictObject({
  v: z.literal(1),
  alg: z.enum(['HS256', 'EdDSA']),
  kid: z.string().min(1).max(64),
  jti: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().nonnegative(),
  aud: z.string().min(1).max(256).optional(),
  call: callSchema,
});

export type TokenPayload = z.infer<typeof payloadSchema>;
export type ToolCall = TokenPayload['call'];

export type TokenCheck =
  | { readonly ok: true; readonly payload: TokenPayload }
  | { readonly ok: false; readonly code: TokenRefusal };

/**
 * Deterministic JSON: object keys sorted by UTF-16 code units, no whitespace, numbers in
 * ECMAScript form (RFC 8785). Two services signing the same call produce the same bytes.
 */
export function canonicalJson(value: JsonValue, depth = 0): string {
  if (depth > MAX_DEPTH) throw new RangeError(`JSON nests deeper than ${MAX_DEPTH} levels`);
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new RangeError('numbers must be finite');
    }
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item, depth + 1)).join(',')}]`;
  }
  const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v, depth + 1)}`).join(',')}}`;
}

/** Signs a payload with the key ring's active key. */
export function encodeToken(payload: TokenPayload, keys: CountersignKeyRing): string {
  const signer = keys.signer;
  if (payload.alg !== signer.alg || payload.kid !== signer.kid) {
    throw new RangeError(`payload names key "${payload.kid}", the active key is "${signer.kid}"`);
  }
  const body = Buffer.from(canonicalJson(payload), 'utf8').toString('base64url');
  const signingInput = `${TOKEN_PREFIX}.${body}`;
  const signature = signer.sign(Buffer.from(signingInput, 'ascii'));
  return `${signingInput}.${Buffer.from(signature).toString('base64url')}`;
}

/**
 * Checks a token in Countersign's order: shape, key, signature, expiry, then the approver it is
 * bound to. `now` is in Unix seconds; a token is valid up to and including its `exp` second.
 */
export function verifyToken(
  token: string,
  keys: CountersignKeyRing,
  now: number,
  audience?: string,
): TokenCheck {
  const decoded = decode(token);
  if (decoded === null) return { ok: false, code: 'malformed' };
  const { payload, signingInput, signature } = decoded;
  const verifier = keys.verifier(payload.kid);
  if (verifier?.alg !== payload.alg) return { ok: false, code: 'unknown_key' };
  if (!verifier.verify(signingInput, signature)) return { ok: false, code: 'bad_signature' };
  if (now > payload.exp) return { ok: false, code: 'expired' };
  // A bound token needs the same approver; an unbound token accepts anyone.
  if (payload.aud !== undefined && payload.aud !== audience) {
    return { ok: false, code: 'wrong_audience' };
  }
  return { ok: true, payload };
}

interface DecodedToken {
  readonly payload: TokenPayload;
  readonly signingInput: Uint8Array;
  readonly signature: Uint8Array;
}

function decode(token: string): DecodedToken | null {
  if (token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split('.');
  const [prefix, body, signature] = parts;
  if (parts.length !== 3 || prefix !== TOKEN_PREFIX || !body || !signature) return null;
  if (!isBase64Url(body) || !isBase64Url(signature)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    payload: parsed.data,
    signingInput: Buffer.from(`${prefix}.${body}`, 'ascii'),
    signature: Buffer.from(signature, 'base64url'),
  };
}

function isBase64Url(segment: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(segment) && segment.length % 4 !== 1;
}
