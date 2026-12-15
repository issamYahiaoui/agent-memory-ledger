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
  const token = confirmation.issue(intent, now, later);

  it('accepts its own token for the same intent before expiry', async () => {
    await expect(confirmation.redeem(token, intent, now)).resolves.toBe(true);
  });

  it('rejects the token for another version, memory or tenant', async () => {
    await expect(confirmation.redeem(token, { ...intent, version: 3 }, now)).resolves.toBe(false);
    await expect(
      confirmation.redeem(
        token,
        { ...intent, memoryId: MemoryId('00000000-0000-4000-8000-000000000002') },
        now,
      ),
    ).resolves.toBe(false);
    await expect(
      confirmation.redeem(token, { ...intent, tenantId: TenantId('globex') }, now),
    ).resolves.toBe(false);
  });

  it('rejects expired, tampered, foreign and malformed tokens', async () => {
    await expect(confirmation.redeem(token, intent, later)).resolves.toBe(false);
    const [, signature] = token.split('.');
    await expect(
      confirmation.redeem(`${later.getTime() + 1}.${signature}`, intent, now),
    ).resolves.toBe(false);
    const other = new HmacForgetConfirmation(Buffer.alloc(32, 2)).issue(intent, now, later);
    await expect(confirmation.redeem(other, intent, now)).resolves.toBe(false);
    for (const bad of ['', 'abc', '1.2.3', `x.${signature}`]) {
      await expect(confirmation.redeem(bad, intent, now)).resolves.toBe(false);
    }
  });
});
