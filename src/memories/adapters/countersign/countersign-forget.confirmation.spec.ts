import { MemoryId, TenantId } from '../../domain/value-objects.js';
import { CountersignForgetConfirmation } from './countersign-forget.confirmation.js';
import { CountersignKeyRing } from './key-ring.js';
import { InMemorySpentTokenStore } from './spent-token.store.js';
import { encodeToken, verifyToken } from './token.js';

const secret = (fill: number) => Buffer.alloc(32, fill).toString('base64url');
const ring = (...entries: object[]) => CountersignKeyRing.fromJson(JSON.stringify(entries));

describe('CountersignForgetConfirmation', () => {
  const keys = ring({ kid: 'k1', alg: 'HS256', secret: secret(1), active: true });
  const intent = {
    tenantId: TenantId('acme'),
    memoryId: MemoryId('00000000-0000-4000-8000-000000000001'),
    version: 2,
  };
  const issuedAt = new Date('2026-01-01T00:00:00Z');
  const expiresAt = new Date(issuedAt.getTime() + 300_000);
  const now = new Date(issuedAt.getTime() + 10_000);
  const setup = () => {
    const confirmation = new CountersignForgetConfirmation(keys, new InMemorySpentTokenStore());
    return { confirmation, token: confirmation.issue(intent, issuedAt, expiresAt) };
  };

  it('issues a Countersign token for the forget call, valid for the preview window', () => {
    const { token } = setup();
    expect(token).toMatch(/^ctsg1\.[\w-]+\.[\w-]+$/);
    const checked = verifyToken(token, keys, now.getTime() / 1000);
    expect(checked).toMatchObject({
      ok: true,
      payload: {
        alg: 'HS256',
        kid: 'k1',
        iat: issuedAt.getTime() / 1000,
        exp: expiresAt.getTime() / 1000,
        call: {
          name: 'forget',
          arguments: { tenantId: 'acme', memoryId: intent.memoryId, version: 2 },
        },
      },
    });
  });

  it('confirms once: a replayed token is refused', async () => {
    const { confirmation, token } = setup();
    await expect(confirmation.redeem(token, intent, now)).resolves.toBe(true);
    await expect(confirmation.redeem(token, intent, now)).resolves.toBe(false);
  });

  it('refuses the token for another version, memory or tenant, and leaves it unspent', async () => {
    const { confirmation, token } = setup();
    for (const other of [
      { ...intent, version: 3 },
      { ...intent, memoryId: MemoryId('00000000-0000-4000-8000-000000000002') },
      { ...intent, tenantId: TenantId('globex') },
    ]) {
      await expect(confirmation.redeem(token, other, now)).resolves.toBe(false);
    }
    await expect(confirmation.redeem(token, intent, now)).resolves.toBe(true);
  });

  it('refuses an altered token: the signed arguments cannot change', async () => {
    const { confirmation, token } = setup();
    const [prefix, body, signature] = token.split('.') as [string, string, string];
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      call: { arguments: { version: number } };
    };
    payload.call.arguments.version = 3;
    const altered = `${prefix}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${signature}`;
    await expect(confirmation.redeem(altered, { ...intent, version: 3 }, now)).resolves.toBe(false);
  });

  it('refuses expired, foreign-key, other-tool, bound and malformed tokens', async () => {
    const { confirmation, token } = setup();
    await expect(
      confirmation.redeem(token, intent, new Date(expiresAt.getTime() + 1000)),
    ).resolves.toBe(false);

    const foreign = new CountersignForgetConfirmation(
      ring({ kid: 'k1', alg: 'HS256', secret: secret(2), active: true }),
      new InMemorySpentTokenStore(),
    ).issue(intent, issuedAt, expiresAt);
    await expect(confirmation.redeem(foreign, intent, now)).resolves.toBe(false);

    const base = {
      v: 1 as const,
      alg: 'HS256' as const,
      kid: 'k1',
      iat: issuedAt.getTime() / 1000,
      exp: expiresAt.getTime() / 1000,
    };
    const args = { tenantId: 'acme', memoryId: intent.memoryId, version: 2 };
    const otherTool = encodeToken(
      {
        ...base,
        jti: 'AAAAAAAAAAAAAAAAAAAAAA',
        call: { name: 'delete_customer', arguments: args },
      },
      keys,
    );
    await expect(confirmation.redeem(otherTool, intent, now)).resolves.toBe(false);
    const bound = encodeToken(
      {
        ...base,
        jti: 'BBBBBBBBBBBBBBBBBBBBBB',
        aud: 'user:1',
        call: { name: 'forget', arguments: args },
      },
      keys,
    );
    await expect(confirmation.redeem(bound, intent, now)).resolves.toBe(false);

    for (const bad of ['', '1.forged', 'ctsg1..', 'ctsg1.e30.AAAA', `${token}x.y`]) {
      await expect(confirmation.redeem(bad, intent, now)).resolves.toBe(false);
    }
  });

  it('accepts tokens from a retired key during rotation, and signs with the active one', async () => {
    const before = new CountersignForgetConfirmation(
      ring({ kid: 'old', alg: 'HS256', secret: secret(3), active: true }),
      new InMemorySpentTokenStore(),
    );
    const pending = before.issue(intent, issuedAt, expiresAt);
    const rotated = ring(
      { kid: 'new', alg: 'HS256', secret: secret(4), active: true },
      { kid: 'old', alg: 'HS256', secret: secret(3) },
    );
    const after = new CountersignForgetConfirmation(rotated, new InMemorySpentTokenStore());
    await expect(after.redeem(pending, intent, now)).resolves.toBe(true);
    expect(verifyToken(after.issue(intent, issuedAt, expiresAt), rotated, 0)).toMatchObject({
      payload: { kid: 'new' },
    });
  });
});
