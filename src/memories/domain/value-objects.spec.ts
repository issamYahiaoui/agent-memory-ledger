import { InvalidMemoryValueError } from './errors.js';
import {
  CONTENT_MAX_LENGTH,
  Importance,
  MemoryContent,
  MemoryId,
  Provenance,
  SubjectId,
  TenantId,
} from './value-objects.js';

describe('value objects', () => {
  it.each(['acme', 'tenant_1', 'org:team@eu-1.prod'])('accepts identifier %s', (raw) => {
    expect(TenantId(raw)).toBe(raw);
    expect(SubjectId(raw)).toBe(raw);
  });

  it.each(['', 'has space', 'a/b', 'x'.repeat(129)])('rejects identifier %j', (raw) => {
    expect(() => TenantId(raw)).toThrow(InvalidMemoryValueError);
  });

  it('normalises memory ids to lower case and rejects non-UUIDs', () => {
    expect(MemoryId('00000000-0000-4000-8000-00000000000A')).toBe(
      '00000000-0000-4000-8000-00000000000a',
    );
    expect(() => MemoryId('not-a-uuid')).toThrow(InvalidMemoryValueError);
  });

  it('trims content and enforces its length', () => {
    expect(MemoryContent('  likes jazz  ')).toBe('likes jazz');
    expect(() => MemoryContent('   ')).toThrow(InvalidMemoryValueError);
    expect(() => MemoryContent('x'.repeat(CONTENT_MAX_LENGTH + 1))).toThrow(
      InvalidMemoryValueError,
    );
  });

  it.each([0, 0.25, 1])('accepts importance %d', (raw) => {
    expect(Importance(raw)).toBe(raw);
  });

  it.each([-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY])('rejects importance %d', (raw) => {
    expect(() => Importance(raw)).toThrow(InvalidMemoryValueError);
  });

  it('requires a non-empty reason for every decision', () => {
    expect(Provenance('policy', ' duplicate of an existing fact ')).toEqual({
      actor: 'policy',
      reason: 'duplicate of an existing fact',
    });
    expect(() => Provenance('api', ' ')).toThrow(InvalidMemoryValueError);
  });
});
