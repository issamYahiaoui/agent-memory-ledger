import { createHmac, timingSafeEqual } from 'node:crypto';
import { ForgetConfirmation, type ForgetIntent } from '../application/ports.js';

/**
 * Confirmation tokens signed with HMAC-SHA256: `<expiry ms>.<signature>`, where the signature
 * covers the tenant, the memory, its version and the expiry. Stateless; any instance with the
 * same secret can verify.
 */
export class HmacForgetConfirmation extends ForgetConfirmation {
  constructor(private readonly secret: Uint8Array) {
    super();
  }

  issue(intent: ForgetIntent, _issuedAt: Date, expiresAt: Date): string {
    const expiry = expiresAt.getTime().toString();
    return `${expiry}.${this.sign(intent, expiry)}`;
  }

  redeem(token: string, intent: ForgetIntent, now: Date): Promise<boolean> {
    return Promise.resolve(this.verify(token, intent, now));
  }

  private verify(token: string, intent: ForgetIntent, now: Date): boolean {
    const [expiry, signature, ...rest] = token.split('.');
    if (expiry === undefined || signature === undefined || rest.length > 0) return false;
    if (!/^\d{1,15}$/.test(expiry) || Number(expiry) <= now.getTime()) return false;
    const expected = Buffer.from(this.sign(intent, expiry), 'base64url');
    const given = Buffer.from(signature, 'base64url');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  private sign(intent: ForgetIntent, expiry: string): string {
    return createHmac('sha256', this.secret)
      .update(['forget', intent.tenantId, intent.memoryId, intent.version, expiry].join('\n'))
      .digest('base64url');
  }
}
