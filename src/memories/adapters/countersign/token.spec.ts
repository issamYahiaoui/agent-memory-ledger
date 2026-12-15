import { readFileSync } from 'node:fs';
import { CountersignKeyRing } from './key-ring.js';
import { canonicalJson, encodeToken, verifyToken, type JsonValue, type ToolCall } from './token.js';

/**
 * The cross-language vectors of `agent-tool-confirm` (spec/vectors.json, MIT), copied unchanged.
 * Passing them means a token from this service and one from the Countersign library are the same
 * bytes, and each verifies where the other does.
 */
interface Vectors {
  keys: {
    hmac: { kid: string; secret: string };
    ed25519: { kid: string; seed: string; publicKey: string };
  };
  canonical: { input: JsonValue; output: string }[];
  sign: {
    name: string;
    key: 'hmac' | 'ed25519';
    call: ToolCall;
    iat: number;
    ttl: number;
    jti: string;
    audience?: string;
    token: string;
  }[];
  verify: {
    name: string;
    token: string;
    now: number;
    audience?: string;
    expect: { ok: ToolCall } | { error: string };
  }[];
}

const vectors = JSON.parse(
  readFileSync(
    new URL('../../../../test/fixtures/countersign-vectors.json', import.meta.url),
    'utf8',
  ),
) as Vectors;

const { hmac, ed25519 } = vectors.keys;
const hmacEntry = { kid: hmac.kid, alg: 'HS256', secret: hmac.secret };
const edSigner = { kid: ed25519.kid, alg: 'EdDSA', seed: ed25519.seed };
const ringFor = (active: 'hmac' | 'ed25519') =>
  CountersignKeyRing.fromJson(
    JSON.stringify([
      { ...hmacEntry, active: active === 'hmac' },
      { ...edSigner, active: active === 'ed25519' },
    ]),
  );

describe('Countersign token format', () => {
  it.each(vectors.canonical)('serialises canonical JSON like the library (%#)', (vector) => {
    expect(canonicalJson(vector.input)).toBe(vector.output);
  });

  it.each(vectors.sign)('signs "$name" to the same bytes', (vector) => {
    const keys = ringFor(vector.key);
    const token = encodeToken(
      {
        v: 1,
        alg: keys.signer.alg,
        kid: keys.signer.kid,
        jti: vector.jti,
        iat: vector.iat,
        exp: vector.iat + vector.ttl,
        ...(vector.audience === undefined ? {} : { aud: vector.audience }),
        call: vector.call,
      },
      keys,
    );
    expect(token).toBe(vector.token);
  });

  it.each(vectors.verify)('verifies "$name" with the same outcome', (vector) => {
    const result = verifyToken(vector.token, ringFor('hmac'), vector.now, vector.audience);
    if ('ok' in vector.expect) {
      expect(result).toMatchObject({ ok: true, payload: { call: vector.expect.ok } });
    } else {
      expect(result).toEqual({ ok: false, code: vector.expect.error });
    }
  });

  it('verifies Ed25519 tokens with only the public key', () => {
    const verifyOnly = CountersignKeyRing.fromJson(
      JSON.stringify([
        { ...hmacEntry, active: true },
        { kid: ed25519.kid, alg: 'EdDSA', publicKey: ed25519.publicKey },
      ]),
    );
    const edToken = vectors.sign.find((v) => v.key === 'ed25519')!;
    expect(verifyToken(edToken.token, verifyOnly, edToken.iat).ok).toBe(true);
  });

  it('refuses a token whose algorithm differs from its key id', () => {
    const hmacToken = vectors.sign.find((v) => v.key === 'hmac')!;
    const sameKidOtherAlg = CountersignKeyRing.fromJson(
      JSON.stringify([{ kid: hmac.kid, alg: 'EdDSA', seed: ed25519.seed, active: true }]),
    );
    expect(verifyToken(hmacToken.token, sameKidOtherAlg, hmacToken.iat)).toEqual({
      ok: false,
      code: 'unknown_key',
    });
  });
});

describe('CountersignKeyRing', () => {
  const secret = Buffer.alloc(32, 7).toString('base64url');

  it.each([
    ['not JSON', '{'],
    ['an empty ring', '[]'],
    ['no active key', JSON.stringify([{ kid: 'a', alg: 'HS256', secret }])],
    [
      'two active keys',
      JSON.stringify([
        { kid: 'a', alg: 'HS256', secret, active: true },
        { kid: 'b', alg: 'HS256', secret, active: true },
      ]),
    ],
    [
      'a repeated key id',
      JSON.stringify([
        { kid: 'a', alg: 'HS256', secret, active: true },
        { kid: 'a', alg: 'HS256', secret },
      ]),
    ],
    [
      'a short secret',
      JSON.stringify([{ kid: 'a', alg: 'HS256', secret: 'c2hvcnQtc2VjcmV0', active: true }]),
    ],
    [
      'an active verify-only key',
      JSON.stringify([{ kid: 'e', alg: 'EdDSA', publicKey: ed25519.publicKey, active: true }]),
    ],
  ])('refuses %s without echoing key material', (_name, json) => {
    expect(() => CountersignKeyRing.fromJson(json)).toThrow(/COUNTERSIGN_KEYS/);
    try {
      CountersignKeyRing.fromJson(json);
    } catch (error) {
      expect(String(error)).not.toContain(secret);
      expect(String(error)).not.toContain('c2hvcnQtc2VjcmV0');
    }
  });
});
