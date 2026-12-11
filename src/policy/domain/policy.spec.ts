import {
  CONTENT_MAX_LENGTH,
  Importance,
  MemoryContent,
  MemoryId,
} from '../../memories/domain/value-objects.js';
import type { CandidateFact } from './candidate-fact.js';
import type { Comparison, Relation } from './comparison.js';
import { decide, mergeContent, settleMerge } from './policy.js';

const ID_A = MemoryId('00000000-0000-4000-8000-00000000000a');
const ID_B = MemoryId('00000000-0000-4000-8000-00000000000b');

const candidate = (
  content = 'Prefers green tea in the morning',
  importance = 0.5,
): CandidateFact => ({
  content: MemoryContent(content),
  importance: Importance(importance),
});
const compared = (relation: Relation, similarity = 0.6, memoryId = ID_A): Comparison => ({
  memoryId,
  content: 'Prefers green tea',
  similarity,
  relation,
});

describe('write policy (decide)', () => {
  it('rejects a candidate below the minimum importance, whatever it matches', () => {
    expect(decide(candidate('x', 0.1), [compared('refinement')], { minImportance: 0.2 })).toEqual({
      kind: 'reject',
      targetId: null,
      reason: 'importance 0.10 is below the minimum of 0.20',
    });
  });

  it('accepts a candidate exactly at the minimum importance', () => {
    expect(decide(candidate('x', 0.2), [], { minImportance: 0.2 }).kind).toBe('add');
  });

  it('adds when there are no stored memories', () => {
    expect(decide(candidate(), [])).toEqual({
      kind: 'add',
      reason: 'no stored memory is related to this fact',
    });
  });

  it('adds when every stored memory is unrelated', () => {
    expect(decide(candidate(), [compared('unrelated', 0.2)]).kind).toBe('add');
  });

  it('rejects a duplicate and names the memory it duplicates', () => {
    expect(decide(candidate(), [compared('duplicate', 0.95)])).toEqual({
      kind: 'reject',
      targetId: ID_A,
      reason: `duplicate of memory ${ID_A} (similarity 0.95)`,
    });
  });

  it('updates a memory the candidate refines', () => {
    expect(decide(candidate(), [compared('refinement', 0.67)])).toEqual({
      kind: 'update',
      targetId: ID_A,
      reason: `refines memory ${ID_A} (similarity 0.67)`,
    });
  });

  it('merges a complement into the stored memory', () => {
    expect(decide(candidate('Drinks it without sugar'), [compared('complement', 0.3)])).toEqual({
      kind: 'merge',
      targetId: ID_A,
      reason: `complements memory ${ID_A} (similarity 0.30)`,
    });
  });

  describe('settleMerge', () => {
    const merge = {
      kind: 'merge',
      targetId: ID_A,
      reason: `complements memory ${ID_A} (similarity 0.30)`,
    } as const;

    it('keeps a merge whose statement fits in one memory', () => {
      expect(settleMerge(merge, 'x'.repeat(CONTENT_MAX_LENGTH))).toBe(merge);
    });

    it('adds the candidate instead when the merged statement would be too long', () => {
      expect(settleMerge(merge, 'x'.repeat(CONTENT_MAX_LENGTH + 1))).toEqual({
        kind: 'add',
        reason: `complements memory ${ID_A} (similarity 0.30), but the merge would be too long`,
      });
    });
  });

  it('marks a contradiction', () => {
    expect(decide(candidate('Hates green tea'), [compared('contradiction', 0.8)])).toEqual({
      kind: 'contradiction',
      targetId: ID_A,
      reason: `contradicts memory ${ID_A} (similarity 0.80)`,
    });
  });

  it('acts on the most similar related memory, ignoring more similar unrelated ones', () => {
    const verdict = decide(candidate(), [
      compared('unrelated', 0.99, ID_A),
      compared('complement', 0.4, ID_A),
      compared('refinement', 0.7, ID_B),
    ]);
    expect(verdict).toMatchObject({ kind: 'update', targetId: ID_B });
  });

  it('breaks similarity ties in favour of the memory listed first', () => {
    const verdict = decide(candidate(), [
      compared('duplicate', 0.9, ID_A),
      compared('contradiction', 0.9, ID_B),
    ]);
    expect(verdict).toMatchObject({ kind: 'reject', targetId: ID_A });
  });

  it('mergeContent joins the two statements, stored wording first', () => {
    expect(mergeContent('Prefers green tea', 'Drinks it without sugar')).toBe(
      'Prefers green tea; Drinks it without sugar',
    );
  });

  it('mergeContent trims trailing punctuation from the stored statement', () => {
    expect(mergeContent('Has a dog. ', ' Named Rex ')).toBe('Has a dog; Named Rex');
  });
});
