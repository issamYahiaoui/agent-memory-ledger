import { InMemorySpendLedger } from '../adapters/in-memory-spend.ledger.js';
import { FixedClock } from '../../memories/testing/fixtures.js';
import { LlmBudgetSpentError } from '../domain/monthly-budget.js';
import { LlmBudget } from './llm-budget.js';

describe('LlmBudget', () => {
  const december = new Date('2026-12-07T12:00:00Z');

  it('has no limit when none is configured, and still records nothing it cannot price', async () => {
    const ledger = new InMemorySpendLedger();
    const budget = new LlmBudget(ledger, new FixedClock(december), undefined);
    expect(await budget.remainingUsd()).toBeUndefined();
    await expect(budget.assertAvailable()).resolves.toBeUndefined();
    await budget.record(undefined);
    await budget.record(0);
    expect(await ledger.spent('2026-12')).toBe(0);
  });

  it('adds each cost to the current month and reports what is left', async () => {
    const ledger = new InMemorySpendLedger();
    const budget = new LlmBudget(ledger, new FixedClock(december), 1);
    await budget.record(0.25);
    await budget.record(0.5);
    expect(await ledger.spent('2026-12')).toBeCloseTo(0.75);
    expect(await budget.remainingUsd()).toBeCloseTo(0.25);
    await expect(budget.assertAvailable()).resolves.toBeUndefined();
  });

  it('refuses once the cap is reached', async () => {
    const ledger = new InMemorySpendLedger();
    await ledger.add('2026-12', 1.2);
    const budget = new LlmBudget(ledger, new FixedClock(december), 1);
    expect(await budget.remainingUsd()).toBe(0);
    await expect(budget.assertAvailable()).rejects.toBeInstanceOf(LlmBudgetSpentError);
  });

  it('ignores what earlier months spent', async () => {
    const ledger = new InMemorySpendLedger();
    await ledger.add('2026-11', 50);
    const budget = new LlmBudget(ledger, new FixedClock(december), 1);
    expect(await budget.remainingUsd()).toBe(1);
  });
});
