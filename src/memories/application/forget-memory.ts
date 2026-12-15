import { Injectable } from '@nestjs/common';
import type { MemorySnapshot } from '../domain/memory.js';
import { MemoryId, Provenance, TenantId } from '../domain/value-objects.js';
import { stampFrom } from './memory-use-cases.js';
import {
  Clock,
  ForgetConfirmation,
  IdGenerator,
  InvalidConfirmationError,
  MemoryNotFoundError,
  MemoryRepository,
} from './ports.js';

export const FORGET_CONFIRMATION_TTL_MS = 5 * 60_000;

export interface ForgetMemoryCommand {
  readonly tenantId: string;
  readonly memoryId: string;
  readonly reason: string;
  /** Absent: preview only. Present: the token from the preview, which performs the forget. */
  readonly confirmationToken?: string | undefined;
}

export type ForgetMemoryResult =
  | {
      readonly status: 'confirmation_required';
      readonly memory: MemorySnapshot;
      readonly confirmationToken: string;
      readonly expiresAt: Date;
    }
  | { readonly status: 'forgotten'; readonly memory: MemorySnapshot };

/**
 * Forgetting erases a memory's content, so it takes two calls: the first shows what would be
 * forgotten and returns a short-lived confirmation token; the second, with that token, forgets.
 * The ledger keeps the `MemoryForgotten` event and the reason, not the content.
 */
@Injectable()
export class ForgetMemory {
  constructor(
    private readonly memories: MemoryRepository,
    private readonly confirmation: ForgetConfirmation,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(command: ForgetMemoryCommand): Promise<ForgetMemoryResult> {
    const tenantId = TenantId(command.tenantId);
    const memoryId = MemoryId(command.memoryId);
    const provenance = Provenance('api', command.reason);
    const memory = await this.memories.findById(tenantId, memoryId);
    if (memory === null) {
      throw new MemoryNotFoundError(memoryId);
    }
    const intent = { tenantId, memoryId, version: memory.version };
    const now = this.clock.now();

    if (command.confirmationToken === undefined) {
      // Whole seconds, so every adapter's token expires at exactly the time the preview shows.
      const expiresAt = new Date(
        Math.floor((now.getTime() + FORGET_CONFIRMATION_TTL_MS) / 1000) * 1000,
      );
      return {
        status: 'confirmation_required',
        memory: memory.snapshot,
        confirmationToken: this.confirmation.issue(intent, now, expiresAt),
        expiresAt,
      };
    }
    if (!(await this.confirmation.redeem(command.confirmationToken, intent, now))) {
      throw new InvalidConfirmationError();
    }
    memory.forget(provenance, stampFrom(this.clock, this.ids));
    await this.memories.save(memory);
    return { status: 'forgotten', memory: memory.snapshot };
  }
}
