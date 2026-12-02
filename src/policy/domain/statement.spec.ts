import { isValueChange, parseStatement } from './statement.js';

const change = (a: string, b: string) => isValueChange(parseStatement(a), parseStatement(b));

describe('parseStatement', () => {
  it('keeps every word, stems content terms and tracks polarity', () => {
    const s = parseStatement("The user doesn't like cats.");
    expect(s.words).toEqual(['the', 'user', 'does', 'not', 'like', 'cats']);
    expect([...s.terms]).toEqual(['cat']);
    expect(s.polarity).toBe(-1);
  });
});

describe('isValueChange', () => {
  it.each([
    ['Lives in Paris', 'Lives in Lyon'],
    ['Lives in Paris.', 'lives in New York'],
    ['Works at Acme as an engineer', 'Works at Globex as an engineer'],
  ])('%j against %j is a changed value', (a, b) => {
    expect(change(a, b)).toBe(true);
  });

  it.each([
    ['Lives in Paris', 'Lives in Paris'],
    ['Prefers green tea in the morning', 'Prefers green tea'],
    ['Drinks coffee', 'Never drinks coffee'],
    ['The dog Rex is a beagle', 'Has a dog named Rex'],
    ['I lived in Lisbon in 1995', 'I lived in Paris in 2001'],
    ['Lives in Paris', 'Lives in it'],
  ])('%j against %j is not', (a, b) => {
    expect(change(a, b)).toBe(false);
  });
});
