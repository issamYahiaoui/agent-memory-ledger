import { MemoryId, TenantId } from '../domain/value-objects.js';
import { HmacForgetConfirmation } from './hmac-forget.confirmation.js';

describe('HmacForgetConfirmation', () => {
  const confirmation = new HmacForgetConfirmation(Buffer.alloc(32, 1));
  const intent = {
    tenantId: TenantId('acme'),
    memoryId: MemoryId('00000000-0000-4000-8000-000000000001'),
    version: 2,
  };
  const now = new Date('2026-01-01T00:00:00Z');
  const later = new Date(now.getTime() + 60_000);
  const token = confirmation.issue(intent, later);

  it('accepts its own token for the same intent before expiry', () => {
    expect(confirmation.verify(token, intent, now)).toBe(true);
  });

  it('rejects the token for another version, memory or tenant', () => {
    expect(confirmation.verify(token, { ...intent, version: 3 }, now)).toBe(false);
    expect(
      confirmation.verify(
        token,
        { ...intent, memoryId: MemoryId('00000000-0000-4000-8000-000000000002') },
        now,
      ),
    ).toBe(false);
    expect(confirmation.verify(token, { ...intent, tenantId: TenantId('globex') }, now)).toBe(
      false,
    );
  });

  it('rejects expired, tampered, foreign and malformed tokens', () => {
    expect(confirmation.verify(token, intent, later)).toBe(false);
    const [, signature] = token.split('.');
    expect(confirmation.verify(`${later.getTime() + 1}.${signature}`, intent, now)).toBe(false);
    const other = new HmacForgetConfirmation(Buffer.alloc(32, 2)).issue(intent, later);
    expect(confirmation.verify(other, intent, now)).toBe(false);
    for (const bad of ['', 'abc', '1.2.3', `x.${signature}`]) {
      expect(confirmation.verify(bad, intent, now)).toBe(false);
    }
  });
});
