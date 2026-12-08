import { createHash, timingSafeEqual } from 'node:crypto';

/** A tenant's credential. Only its SHA-256 hash is stored; the plaintext is shown once. */
export interface IssuedApiKey {
  /** `lk_` followed by 43 base64url characters (32 random bytes). */
  readonly plaintext: string;
  readonly hash: string;
  /** The first characters of the key, safe to display and log. */
  readonly prefix: string;
}

export const API_KEY_PREFIX = 'lk_';
const API_KEY_PATTERN = /^lk_[A-Za-z0-9_-]{43}$/;
const RANDOM_BYTES = 32;

export class MalformedApiKeyError extends Error {
  readonly code = 'malformed_api_key';

  constructor() {
    super('The API key is malformed');
    this.name = 'MalformedApiKeyError';
  }
}

/** Builds a key from caller-supplied random bytes, so the domain stays deterministic in tests. */
export function issueApiKey(random: Uint8Array): IssuedApiKey {
  if (random.length !== RANDOM_BYTES) {
    throw new RangeError(`An API key needs exactly ${RANDOM_BYTES} random bytes`);
  }
  const plaintext = API_KEY_PREFIX + Buffer.from(random).toString('base64url');
  return { plaintext, hash: hashApiKey(plaintext), prefix: displayPrefix(plaintext) };
}

/** Hash of a presented key, for lookup. Rejects anything that is not shaped like a key. */
export function hashApiKey(plaintext: string): string {
  if (!API_KEY_PATTERN.test(plaintext)) {
    throw new MalformedApiKeyError();
  }
  return createHash('sha256').update(plaintext).digest('hex');
}

/** Compares two key hashes in constant time, so a response time does not leak a matching prefix. */
export function sameKeyHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

export function displayPrefix(plaintext: string): string {
  return plaintext.slice(0, API_KEY_PREFIX.length + 6);
}

export { RANDOM_BYTES as API_KEY_RANDOM_BYTES };
