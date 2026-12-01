import { InvalidMemoryValueError } from './errors.js';

declare const brand: unique symbol;
/** A primitive that can only be produced by its validating factory. */
type Brand<T, B extends string> = T & { readonly [brand]: B };

export type TenantId = Brand<string, 'TenantId'>;
export type SubjectId = Brand<string, 'SubjectId'>;
export type MemoryId = Brand<string, 'MemoryId'>;
export type MemoryContent = Brand<string, 'MemoryContent'>;
export type Importance = Brand<number, 'Importance'>;

export const IDENTIFIER_MAX_LENGTH = 128;
export const CONTENT_MAX_LENGTH = 4000;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9._:@-]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function identifier(kind: string, raw: string): string {
  if (raw.length === 0 || raw.length > IDENTIFIER_MAX_LENGTH || !IDENTIFIER_PATTERN.test(raw)) {
    throw new InvalidMemoryValueError(
      `${kind} must be 1-${IDENTIFIER_MAX_LENGTH} characters of letters, digits or . _ : @ -`,
    );
  }
  return raw;
}

export const TenantId = (raw: string): TenantId => identifier('Tenant id', raw) as TenantId;

/** The end user (or agent) a memory is about. */
export const SubjectId = (raw: string): SubjectId => identifier('Subject id', raw) as SubjectId;

export const MemoryId = (raw: string): MemoryId => {
  if (!UUID_PATTERN.test(raw)) {
    throw new InvalidMemoryValueError('Memory id must be a UUID');
  }
  return raw.toLowerCase() as MemoryId;
};

export const MemoryContent = (raw: string): MemoryContent => {
  const text = raw.trim();
  if (text.length === 0 || text.length > CONTENT_MAX_LENGTH) {
    throw new InvalidMemoryValueError(
      `Memory content must be 1-${CONTENT_MAX_LENGTH} characters after trimming`,
    );
  }
  return text as MemoryContent;
};

/** How much a memory should weigh in recall, from 0 (trivia) to 1 (critical). */
export const Importance = (raw: number): Importance => {
  if (!Number.isFinite(raw) || raw < 0 || raw > 1) {
    throw new InvalidMemoryValueError('Importance must be a number between 0 and 1');
  }
  return raw as Importance;
};

/**
 * Who made a write decision and why. Every event carries one; events produced by the write
 * policy also point at the decision record that explains them in full.
 */
export interface Provenance {
  readonly actor: 'api' | 'policy';
  readonly reason: string;
  readonly decisionId?: string;
}

export const REASON_MAX_LENGTH = 1000;

export const Provenance = (
  actor: Provenance['actor'],
  reason: string,
  decisionId?: string,
): Provenance => {
  const text = reason.trim();
  if (text.length === 0 || text.length > REASON_MAX_LENGTH) {
    throw new InvalidMemoryValueError(`A reason of 1-${REASON_MAX_LENGTH} characters is required`);
  }
  return decisionId === undefined ? { actor, reason: text } : { actor, reason: text, decisionId };
};
