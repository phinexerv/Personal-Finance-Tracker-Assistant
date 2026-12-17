import { describe, expect, it } from 'vitest';
import {
  addMoney,
  calculate503020Plan,
  calculateBudgetStatus,
  calculateGoalMonthlySuggestion,
  createTransferSchema,
  FINTRACK_ASSISTANT_SYSTEM_PROMPT,
  formatCurrency,
  subtractMoney,
} from '../index';

describe('money utilities', () => {
  it('formats IDR currency in Indonesian convention', () => {
    expect(formatCurrency('1500000', 'IDR')).toBe('Rp. 1.500.000');
    expect(formatCurrency('-35000', 'IDR')).toBe('-Rp. 35.000');
    expect(formatCurrency('12500.50', 'IDR')).toBe('Rp. 12.500,50');
  });

  it('avoids floating point precision issues in arithmetic', () => {
    expect(addMoney('0.10', '0.20')).toBe('0.30');
    expect(subtractMoney('1500000.00', '35000.25')).toBe('1464999.75');
  });

  it('calculates budget warning thresholds at 80% and 100%', () => {
    expect(calculateBudgetStatus('750000', '1000000').level).toBe('OK');
    expect(calculateBudgetStatus('800000', '1000000').level).toBe('WARNING_80');
    expect(calculateBudgetStatus('1050000', '1000000')).toEqual({
      spent: '1050000.00',
      limit: '1000000.00',
      remaining: '-50000.00',
      percentage: 105,
      level: 'EXCEEDED_100',
    });
  });

  it('calculates goal monthly deposit suggestion accurately', () => {
    const ref = new Date('2026-01-01T00:00:00Z');
    const deadline = new Date('2026-07-01T00:00:00Z'); // ~6 months
    const result = calculateGoalMonthlySuggestion('12000000', '3000000', deadline, ref);
    expect(result.remainingAmount).toBe('9000000.00');
    expect(result.monthsLeft).toBe(6);
    expect(result.suggestedMonthlyDeposit).toBe('1500000.00');
    expect(result.progressPercentage).toBe(25);

    const oneMonthDeadline = new Date('2026-02-01T00:00:00Z'); // 31 days = 1 month
    const oneMonthResult = calculateGoalMonthlySuggestion(
      '5000000',
      '1000000',
      oneMonthDeadline,
      ref,
    );
    expect(oneMonthResult.monthsLeft).toBe(1);
    expect(oneMonthResult.suggestedMonthlyDeposit).toBe('4000000.00');
  });

  it('calculates 50/30/20 allocation', () => {
    expect(calculate503020Plan('10000000')).toEqual({
      monthlyIncome: '10000000.00',
      needs50: '5000000.00',
      wants30: '3000000.00',
      savings20: '2000000.00',
    });
  });

  it('rejects transfer to the same account in Zod schema', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const parsed = createTransferSchema.safeParse({
      fromAccountId: id,
      toAccountId: id,
      amount: '50000',
      date: '2026-05-01',
    });
    expect(parsed.success).toBe(false);
  });

  it('includes the mandatory FinTrack assistant system prompt', () => {
    expect(FINTRACK_ASSISTANT_SYSTEM_PROMPT).toContain('Kamu adalah FinTrack');
    expect(FINTRACK_ASSISTANT_SYSTEM_PROMPT).toContain('Konfirmasi sebelum mengubah data.');
  });
});
