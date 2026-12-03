import { ForgetConfirmation, type ForgetIntent } from '../../../src/memories/application/ports.js';

/**
 * Forget confirmation for a single browser tab: each token is random and remembered with the
 * intent it was issued for, so it confirms exactly that memory at that version until it expires.
 * The service signs tokens with HMAC instead, which needs a server-side secret; a page has none to
 * keep, and nothing outside the tab can call this ledger anyway.
 */
export class SessionForgetConfirmation extends ForgetConfirmation {
  private readonly issued = new Map<string, { key: string; expiresAt: number }>();

  issue(intent: ForgetIntent, expiresAt: Date): string {
    const token = globalThis.crypto.randomUUID();
    this.issued.set(token, { key: intentKey(intent), expiresAt: expiresAt.getTime() });
    return token;
  }

  verify(token: string, intent: ForgetIntent, now: Date): boolean {
    const entry = this.issued.get(token);
    if (entry === undefined || entry.expiresAt <= now.getTime()) return false;
    if (entry.key !== intentKey(intent)) return false;
    this.issued.delete(token);
    return true;
  }
}

function intentKey(intent: ForgetIntent): string {
  return [intent.tenantId, intent.memoryId, intent.version].join('\n');
}
