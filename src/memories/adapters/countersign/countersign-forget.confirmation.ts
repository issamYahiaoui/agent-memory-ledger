import { randomBytes } from 'node:crypto';
import { ForgetConfirmation, type ForgetIntent } from '../../application/ports.js';
import type { CountersignKeyRing } from './key-ring.js';
import type { SpentTokenStore } from './spent-token.store.js';
import { canonicalJson, encodeToken, verifyToken, type ToolCall } from './token.js';

/** The tool name a forget token is signed for, the same as the MCP tool. */
export const FORGET_TOOL = 'forget';

/**
 * Forget confirmation with Countersign tokens (`agent-tool-confirm`): the preview signs the call
 * `forget { tenantId, memoryId, version }`, and the confirmation checks the signature, the expiry,
 * that the call is exactly this forget, then spends the token id so it works once. Any service
 * holding the same key ring can verify or mint these tokens with the Countersign library.
 */
export class CountersignForgetConfirmation extends ForgetConfirmation {
  constructor(
    private readonly keys: CountersignKeyRing,
    private readonly spent: SpentTokenStore,
    private readonly newTokenId: () => string = () => randomBytes(16).toString('base64url'),
  ) {
    super();
  }

  issue(intent: ForgetIntent, issuedAt: Date, expiresAt: Date): string {
    const { signer } = this.keys;
    return encodeToken(
      {
        v: 1,
        alg: signer.alg,
        kid: signer.kid,
        jti: this.newTokenId(),
        iat: Math.floor(issuedAt.getTime() / 1000),
        exp: Math.floor(expiresAt.getTime() / 1000),
        call: forgetCall(intent),
      },
      this.keys,
    );
  }

  async redeem(token: string, intent: ForgetIntent, now: Date): Promise<boolean> {
    // No approver identity reaches this port, so a token bound to one is refused.
    const checked = verifyToken(token, this.keys, now.getTime() / 1000);
    if (!checked.ok) return false;
    const { call, jti, exp } = checked.payload;
    // The token must cover exactly this forget: same tool, tenant, memory and version.
    if (canonicalJson(call) !== canonicalJson(forgetCall(intent))) return false;
    return this.spent.markSpent(jti, new Date(exp * 1000));
  }
}

function forgetCall(intent: ForgetIntent): ToolCall {
  return {
    name: FORGET_TOOL,
    arguments: { tenantId: intent.tenantId, memoryId: intent.memoryId, version: intent.version },
  };
}
