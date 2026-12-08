import { hashApiKey, issueApiKey, MalformedApiKeyError, sameKeyHash } from './api-key.js';

describe('API keys', () => {
  const bytes = new Uint8Array(32).fill(7);

  it('issues a prefixed key whose hash matches what lookup computes', () => {
    const key = issueApiKey(bytes);
    expect(key.plaintext).toMatch(/^lk_[A-Za-z0-9_-]{43}$/);
    expect(key.hash).toBe(hashApiKey(key.plaintext));
    expect(key.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(key.prefix).toBe(key.plaintext.slice(0, 9));
  });

  it('is deterministic for the same bytes and differs for others', () => {
    expect(issueApiKey(bytes)).toEqual(issueApiKey(bytes));
    expect(issueApiKey(new Uint8Array(32).fill(8)).hash).not.toBe(issueApiKey(bytes).hash);
  });

  it('rejects malformed keys and wrong entropy', () => {
    expect(() => hashApiKey('secret')).toThrow(MalformedApiKeyError);
    expect(() => hashApiKey(`lk_${'a'.repeat(42)}`)).toThrow(MalformedApiKeyError);
    expect(() => issueApiKey(new Uint8Array(16))).toThrow(RangeError);
  });

  it('compares key hashes exactly', () => {
    const hash = issueApiKey(bytes).hash;
    expect(sameKeyHash(hash, hash)).toBe(true);
    expect(sameKeyHash(hash, issueApiKey(new Uint8Array(32).fill(8)).hash)).toBe(false);
    expect(sameKeyHash(hash, hash.slice(0, 32))).toBe(false);
  });
});
