import { hashApiKey } from '../domain/api-key.js';
import { rateLimitTracker } from './key-rate-limit.guard.js';

describe('rateLimitTracker', () => {
  const key = `lk_${'a'.repeat(43)}`;

  it('tracks a well-formed bearer key by its hash, never the key itself', () => {
    const tracker = rateLimitTracker({
      headers: { authorization: `Bearer ${key}` },
      ip: '1.2.3.4',
    });
    expect(tracker).toBe(`key:${hashApiKey(key)}`);
    expect(tracker).not.toContain(key);
  });

  it('gives two keys behind one address their own windows', () => {
    const other = `lk_${'b'.repeat(43)}`;
    const a = rateLimitTracker({ headers: { authorization: `Bearer ${key}` }, ip: '1.2.3.4' });
    const b = rateLimitTracker({ headers: { authorization: `bearer ${other}` }, ip: '1.2.3.4' });
    expect(a).not.toBe(b);
  });

  it('falls back to the client address without a well-formed key', () => {
    expect(rateLimitTracker({ headers: {}, ip: '1.2.3.4' })).toBe('ip:1.2.3.4');
    expect(rateLimitTracker({ headers: { authorization: 'Bearer nope' }, ip: '::1' })).toBe(
      'ip:::1',
    );
    expect(rateLimitTracker({ headers: { authorization: 'Basic abc' } })).toBe('ip:unknown');
  });
});
