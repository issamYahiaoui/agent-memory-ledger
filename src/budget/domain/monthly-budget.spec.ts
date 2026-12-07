import { LlmBudgetSpentError, monthOf, remainingBudget } from './monthly-budget.js';

describe('monthly budget', () => {
  it('names the calendar month in UTC', () => {
    expect(monthOf(new Date('2026-12-31T23:59:59.999Z'))).toBe('2026-12');
    expect(monthOf(new Date('2027-01-01T00:00:00.000Z'))).toBe('2027-01');
    // 23:30 on 31 January in New York is already February in UTC.
    expect(monthOf(new Date('2027-01-31T23:30:00-05:00'))).toBe('2027-02');
  });

  it('leaves the difference, and nothing once the cap is reached or passed', () => {
    expect(remainingBudget(5, 1.25)).toBe(3.75);
    expect(remainingBudget(5, 5)).toBe(0);
    expect(remainingBudget(5, 5.4)).toBe(0);
    expect(remainingBudget(0, 0)).toBe(0);
  });

  it('says which month is spent', () => {
    const error = new LlmBudgetSpentError('2026-12');
    expect(error.code).toBe('llm_budget_spent');
    expect(error.message).toContain('2026-12');
  });
});
