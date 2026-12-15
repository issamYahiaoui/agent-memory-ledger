import {
  createHmac,
  createPrivateKey,
  createPublicKey,
  sign,
  timingSafeEqual,
  verify,
  type KeyObject,
} from 'node:crypto';
import { z } from 'zod';

/** A key that verifies tokens; `alg` is fixed per key, so a token cannot choose its algorithm. */
export interface TokenVerifier {
  readonly kid: string;
  readonly alg: 'HS256' | 'EdDSA';
  verify(data: Uint8Array, signature: Uint8Array): boolean;
}

/** A key that also signs. */
export interface TokenSigner extends TokenVerifier {
  sign(data: Uint8Array): Uint8Array;
}

const kid = z.string().min(1).max(64);
const base64url = z.string().regex(/^[A-Za-z0-9_-]+$/, 'must be base64url without padding');

const entrySchema = z.discriminatedUnion('alg', [
  z.strictObject({
    kid,
    alg: z.literal('HS256'),
    secret: base64url.refine((s) => Buffer.from(s, 'base64url').length >= 32, {
      error: 'an HS256 secret must be at least 32 bytes',
    }),
    active: z.boolean().default(false),
  }),
  z
    .strictObject({
      kid,
      alg: z.literal('EdDSA'),
      seed: base64url.optional(),
      publicKey: base64url.optional(),
      active: z.boolean().default(false),
    })
    .refine((entry) => (entry.seed === undefined) !== (entry.publicKey === undefined), {
      error: 'an EdDSA key needs exactly one of "seed" or "publicKey"',
    })
    .refine(
      (entry) => Buffer.from(entry.seed ?? entry.publicKey ?? '', 'base64url').length === 32,
      {
        error: 'an EdDSA seed or public key is 32 bytes',
      },
    ),
]);

type KeyRingEntry = z.output<typeof entrySchema>;

const keyRingSchema = z
  .array(entrySchema)
  .min(1)
  .superRefine((entries, ctx) => {
    const seen = new Set<string>();
    for (const [index, entry] of entries.entries()) {
      if (seen.has(entry.kid)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'kid'],
          message: `duplicate key id "${entry.kid}"`,
        });
      }
      seen.add(entry.kid);
    }
    const active = entries.filter((entry) => entry.active);
    if (active.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        message: `exactly one key must be active, found ${active.length}`,
      });
    } else if (active[0]?.alg === 'EdDSA' && active[0].seed === undefined) {
      ctx.addIssue({ code: 'custom', message: `the active key "${active[0].kid}" needs a "seed"` });
    }
  });

/** The key ring is not valid. The message never contains key material. */
export class KeyRingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KeyRingError';
  }
}

/**
 * Countersign's key ring: the JSON array its `COUNTERSIGN_KEYS` variable holds, so services that
 * share approvals share one value. Exactly one key is active and signs; the others only verify,
 * which is how a key is rotated.
 */
export class CountersignKeyRing {
  private constructor(
    readonly signer: TokenSigner,
    private readonly verifiers: ReadonlyMap<string, TokenVerifier>,
  ) {}

  static fromJson(json: string): CountersignKeyRing {
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      // The parser's message can quote the input, which holds secrets.
      throw new KeyRingError('COUNTERSIGN_KEYS is not valid JSON');
    }
    const parsed = keyRingSchema.safeParse(value);
    if (!parsed.success) {
      // Issue messages and paths only: Zod would otherwise echo the rejected values.
      const issues = parsed.error.issues.map(
        (i) => `${i.path.join('.') || '(ring)'}: ${i.message}`,
      );
      throw new KeyRingError(`COUNTERSIGN_KEYS is invalid: ${issues.join('; ')}`);
    }
    const keys = parsed.data.map(toKey);
    const active = keys[parsed.data.findIndex((entry) => entry.active)];
    if (active === undefined || !('sign' in active)) {
      throw new KeyRingError('COUNTERSIGN_KEYS has no active signing key');
    }
    return new CountersignKeyRing(active, new Map(keys.map((key) => [key.kid, key])));
  }

  verifier(kid: string): TokenVerifier | undefined {
    return this.verifiers.get(kid);
  }
}

function toKey(entry: KeyRingEntry): TokenSigner | TokenVerifier {
  if (entry.alg === 'HS256') return hmacKey(entry.kid, Buffer.from(entry.secret, 'base64url'));
  return entry.seed === undefined
    ? ed25519Verifier(entry.kid, ed25519PublicKey(Buffer.from(entry.publicKey ?? '', 'base64url')))
    : ed25519Signer(entry.kid, Buffer.from(entry.seed, 'base64url'));
}

function hmacKey(kid: string, secret: Uint8Array): TokenSigner {
  const mac = (data: Uint8Array) => createHmac('sha256', secret).update(data).digest();
  return {
    kid,
    alg: 'HS256',
    sign: mac,
    verify: (data, signature) => {
      const expected = mac(data);
      return signature.length === expected.length && timingSafeEqual(signature, expected);
    },
  };
}

// DER headers that wrap a raw 32-byte Ed25519 seed (PKCS #8) or public key (SPKI).
const PKCS8_ED25519 = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');

function ed25519PublicKey(raw: Uint8Array): KeyObject {
  return createPublicKey({ key: Buffer.concat([SPKI_ED25519, raw]), format: 'der', type: 'spki' });
}

function ed25519Verifier(kid: string, publicKey: KeyObject): TokenVerifier {
  return {
    kid,
    alg: 'EdDSA',
    verify: (data, signature) =>
      signature.length === 64 && verify(null, data, publicKey, signature),
  };
}

function ed25519Signer(kid: string, seed: Uint8Array): TokenSigner {
  const privateKey = createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519, seed]),
    format: 'der',
    type: 'pkcs8',
  });
  return {
    ...ed25519Verifier(kid, createPublicKey(privateKey)),
    sign: (data) => sign(null, data, privateKey),
  };
}
