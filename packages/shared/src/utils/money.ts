import Decimal from 'decimal.js';

export type MoneyInput = string | number | Decimal | { toString(): string };

export function toDecimal(value: MoneyInput): Decimal {
  if (value instanceof Decimal || Decimal.isDecimal(value)) {
    return new Decimal(value.toString());
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Nominal uang tidak valid');
    }
    return new Decimal(value.toString());
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      throw new Error('Nominal uang tidak boleh kosong');
    }
    return new Decimal(trimmed);
  }
  if (typeof value === 'object' && value !== null && typeof value.toString === 'function') {
    return new Decimal(value.toString());
  }
  throw new Error('Nominal uang tidak valid');
}

/**
 * Mengonversi nilai uang menjadi string desimal 2 digit (konsisten dengan PostgreSQL DECIMAL(18,2)).
 */
export function toFixedMoneyString(value: MoneyInput): string {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function addMoney(a: MoneyInput, b: MoneyInput): string {
  return toFixedMoneyString(toDecimal(a).plus(toDecimal(b)));
}

export function subtractMoney(a: MoneyInput, b: MoneyInput): string {
  return toFixedMoneyString(toDecimal(a).minus(toDecimal(b)));
}

export function multiplyMoney(a: MoneyInput, b: MoneyInput): string {
  return toFixedMoneyString(toDecimal(a).times(toDecimal(b)));
}

/**
 * Memformat angka uang sesuai konvensi Indonesia (default IDR: "Rp. 1.500.000" / "Rp. 12.500,50").
 */
export function formatCurrency(
  amount: MoneyInput,
  currency: string = 'IDR',
  locale: string = 'id-ID',
): string {
  const dec = toDecimal(amount);
  const isNegative = dec.isNegative();
  const absDec = dec.abs();
  const normalizedCurrency = currency.toUpperCase();

  if (normalizedCurrency === 'IDR') {
    const hasFraction = !absDec.modulo(1).isZero();
    const formattedNumber = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: hasFraction ? 2 : 0,
    }).format(absDec.toNumber());
    return `${isNegative ? '-' : ''}Rp. ${formattedNumber}`;
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: normalizedCurrency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(dec.toNumber());
}

export interface BudgetStatusResult {
  spent: string;
  limit: string;
  remaining: string;
  percentage: number;
  level: 'OK' | 'WARNING_80' | 'EXCEEDED_100';
}

export function calculateBudgetStatus(spent: MoneyInput, limit: MoneyInput): BudgetStatusResult {
  const spentDec = toDecimal(spent);
  const limitDec = toDecimal(limit);
  const remainingDec = limitDec.minus(spentDec);
  const pct = limitDec.isZero()
    ? spentDec.greaterThan(0)
      ? 100
      : 0
    : spentDec.dividedBy(limitDec).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();

  let level: BudgetStatusResult['level'] = 'OK';
  if (pct >= 100) {
    level = 'EXCEEDED_100';
  } else if (pct >= 80) {
    level = 'WARNING_80';
  }

  return {
    spent: toFixedMoneyString(spentDec),
    limit: toFixedMoneyString(limitDec),
    remaining: toFixedMoneyString(remainingDec),
    percentage: pct,
    level,
  };
}

export interface GoalSuggestionResult {
  remainingAmount: string;
  monthsLeft: number;
  suggestedMonthlyDeposit: string;
  progressPercentage: number;
}

export function calculateGoalMonthlySuggestion(
  targetAmount: MoneyInput,
  currentAmount: MoneyInput,
  deadline: Date | null,
  referenceDate: Date = new Date(),
): GoalSuggestionResult {
  const targetDec = toDecimal(targetAmount);
  const currentDec = toDecimal(currentAmount);
  const remainingDec = Decimal.max(0, targetDec.minus(currentDec));

  const progressPercentage = targetDec.isZero()
    ? 0
    : Decimal.min(100, currentDec.dividedBy(targetDec).times(100))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toNumber();

  if (!deadline || remainingDec.isZero()) {
    return {
      remainingAmount: toFixedMoneyString(remainingDec),
      monthsLeft: 0,
      suggestedMonthlyDeposit: toFixedMoneyString(remainingDec),
      progressPercentage,
    };
  }

  const msPerMonth = 1000 * 60 * 60 * 24 * 30.4375;
  const diffMs = deadline.getTime() - referenceDate.getTime();
  const rawMonths = diffMs / msPerMonth;
  const monthsLeft = rawMonths <= 1.1 ? 1 : Math.max(1, Math.round(rawMonths));
  const suggested = remainingDec.dividedBy(monthsLeft).toDecimalPlaces(0, Decimal.ROUND_CEIL);

  return {
    remainingAmount: toFixedMoneyString(remainingDec),
    monthsLeft,
    suggestedMonthlyDeposit: toFixedMoneyString(suggested),
    progressPercentage,
  };
}

export interface BudgetPlan503020 {
  monthlyIncome: string;
  needs50: string;
  wants30: string;
  savings20: string;
}

export function calculate503020Plan(monthlyIncome: MoneyInput): BudgetPlan503020 {
  const income = toDecimal(monthlyIncome);
  return {
    monthlyIncome: toFixedMoneyString(income),
    needs50: toFixedMoneyString(income.times('0.50')),
    wants30: toFixedMoneyString(income.times('0.30')),
    savings20: toFixedMoneyString(income.times('0.20')),
  };
}
