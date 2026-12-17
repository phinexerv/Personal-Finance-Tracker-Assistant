import { formatCurrency } from '@fintrack/shared';

export function formatRp(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return formatCurrency(safe, 'IDR');
}

export function formatCompactRp(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp. ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')}M`;
  if (abs >= 1_000_000) return `${sign}Rp. ${(abs / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  if (abs >= 1_000) return `${sign}Rp. ${Math.round(abs / 1_000)}rb`;
  return `${sign}Rp. ${Math.round(abs)}`;
}

// =========================================================
// 1. SPLIT BILL & PAJAK RESTO (PB1 + SERVICE CHARGE)
// =========================================================
export interface SplitBillPerson {
  id: string;
  name: string;
  subtotal: number;
}

export interface SplitBillPersonResult {
  id: string;
  name: string;
  subtotal: number;
  serviceShare: number;
  taxShare: number;
  discountShare: number;
  total: number;
}

export interface SplitBillResult {
  subtotal: number;
  discountAmount: number;
  serviceAmount: number;
  taxAmount: number;
  grandTotal: number;
  perPersonEqual: number;
  breakdown: SplitBillPersonResult[];
  whatsappText: string;
}

export function calculateSplitBill(params: {
  title: string;
  mode: 'equal' | 'itemized';
  equalSubtotal: number;
  peopleCount: number;
  people: SplitBillPerson[];
  servicePercent: number;
  taxPercent: number;
  discountAmount: number;
  taxAfterService: boolean;
}): SplitBillResult {
  const servicePct = Math.max(0, params.servicePercent || 0) / 100;
  const taxPct = Math.max(0, params.taxPercent || 0) / 100;
  const rawSubtotal =
    params.mode === 'equal'
      ? Math.max(0, params.equalSubtotal || 0)
      : params.people.reduce((acc, p) => acc + Math.max(0, p.subtotal || 0), 0);

  const discount = Math.min(rawSubtotal, Math.max(0, params.discountAmount || 0));
  const netSubtotal = Math.max(0, rawSubtotal - discount);
  const serviceAmount = netSubtotal * servicePct;
  const taxBase = params.taxAfterService ? netSubtotal + serviceAmount : netSubtotal;
  const taxAmount = taxBase * taxPct;
  const grandTotal = netSubtotal + serviceAmount + taxAmount;

  const count = Math.max(1, Math.round(params.peopleCount || 1));
  const perPersonEqual = grandTotal / count;

  const breakdown: SplitBillPersonResult[] =
    params.mode === 'equal'
      ? Array.from({ length: count }, (_, idx) => ({
          id: `p-${idx + 1}`,
          name: `Orang ${idx + 1}`,
          subtotal: rawSubtotal / count,
          discountShare: discount / count,
          serviceShare: serviceAmount / count,
          taxShare: taxAmount / count,
          total: perPersonEqual,
        }))
      : params.people.map((person) => {
          const sub = Math.max(0, person.subtotal || 0);
          const ratio = rawSubtotal > 0 ? sub / rawSubtotal : 0;
          const discShare = discount * ratio;
          const servShare = serviceAmount * ratio;
          const txShare = taxAmount * ratio;
          return {
            id: person.id,
            name: person.name.trim() || 'Tanpa Nama',
            subtotal: sub,
            discountShare: discShare,
            serviceShare: servShare,
            taxShare: txShare,
            total: sub - discShare + servShare + txShare,
          };
        });

  const lines: string[] = [
    `🧾 *Split Bill — ${params.title.trim() || 'Makan Bersama'}*`,
    `Subtotal: ${formatRp(rawSubtotal)}`,
  ];
  if (discount > 0) lines.push(`Diskon: -${formatRp(discount)}`);
  if (serviceAmount > 0) lines.push(`Service (${params.servicePercent}%): ${formatRp(serviceAmount)}`);
  if (taxAmount > 0) lines.push(`Pajak PB1 (${params.taxPercent}%): ${formatRp(taxAmount)}`);
  lines.push(`*Total Tagihan: ${formatRp(grandTotal)}*`, '');

  if (params.mode === 'equal') {
    lines.push(`Bagi rata (${count} orang): *${formatRp(perPersonEqual)} / orang*`);
  } else {
    lines.push('*Rincian Per Orang:*');
    breakdown.forEach((b, idx) => {
      lines.push(`${idx + 1}. ${b.name}: *${formatRp(b.total)}* (menu ${formatRp(b.subtotal)})`);
    });
  }
  lines.push('', '_Dihitung via Finance Fleur Kalkulator_');

  return {
    subtotal: rawSubtotal,
    discountAmount: discount,
    serviceAmount,
    taxAmount,
    grandTotal,
    perPersonEqual,
    breakdown,
    whatsappText: lines.join('\n'),
  };
}

// =========================================================
// 2. COMPOUND INTEREST (BUNGA BERBUNGA)
// =========================================================
export interface CompoundYearRow {
  year: number;
  label: string;
  totalPrincipal: number;
  totalInterest: number;
  balance: number;
  yearlyGain: number;
}

export interface CompoundResult {
  finalBalance: number;
  totalPrincipal: number;
  totalInterest: number;
  returnMultiple: number;
  schedule: CompoundYearRow[];
}

export function calculateCompoundInterest(params: {
  initialPrincipal: number;
  monthlyContribution: number;
  annualReturnPercent: number;
  years: number;
  compoundingPerYear?: number;
}): CompoundResult {
  const initial = Math.max(0, params.initialPrincipal || 0);
  const monthly = Math.max(0, params.monthlyContribution || 0);
  const annualRate = Math.max(0, params.annualReturnPercent || 0) / 100;
  const years = Math.max(1, Math.min(50, Math.round(params.years || 1)));
  const monthlyRate = annualRate / 12;

  let balance = initial;
  let totalPrincipal = initial;
  const schedule: CompoundYearRow[] = [];

  for (let y = 1; y <= years; y++) {
    const startBal = balance;
    for (let m = 1; m <= 12; m++) {
      balance = (balance + monthly) * (1 + monthlyRate);
      totalPrincipal += monthly;
    }
    const totalInterest = Math.max(0, balance - totalPrincipal);
    const yearlyGain = Math.max(0, balance - startBal - monthly * 12);
    schedule.push({
      year: y,
      label: `Thn ${y}`,
      totalPrincipal: Math.round(totalPrincipal),
      totalInterest: Math.round(totalInterest),
      balance: Math.round(balance),
      yearlyGain: Math.round(yearlyGain),
    });
  }

  const finalBalance = Math.round(balance);
  const finalPrincipal = Math.round(totalPrincipal);
  const finalInterest = Math.max(0, finalBalance - finalPrincipal);

  return {
    finalBalance,
    totalPrincipal: finalPrincipal,
    totalInterest: finalInterest,
    returnMultiple: finalPrincipal > 0 ? finalBalance / finalPrincipal : 0,
    schedule,
  };
}

// =========================================================
// 3. DANA DARURAT IDEAL
// =========================================================
export type MaritalDependentsProfile = 'single' | 'married_no_kids' | 'married_1_2_kids' | 'family_3_plus';
export type JobStabilityProfile = 'stable' | 'moderate' | 'freelance';

export interface EmergencyFundResult {
  monthlyCoreNeed: number;
  recommendedMonths: number;
  minMonths: number;
  maxMonths: number;
  targetAmount: number;
  gapAmount: number;
  progressPercent: number;
  monthsToReach: number | null;
  allocations: Array<{ name: string; percent: number; amount: number; note: string }>;
}

export function calculateEmergencyFund(params: {
  monthlyExpense: number;
  monthlyDebt: number;
  currentSaved: number;
  monthlySavingAbility: number;
  dependents: MaritalDependentsProfile;
  jobStability: JobStabilityProfile;
}): EmergencyFundResult {
  const core = Math.max(0, (params.monthlyExpense || 0) + (params.monthlyDebt || 0));

  const baseByDependents: Record<MaritalDependentsProfile, number> = {
    single: 3,
    married_no_kids: 6,
    married_1_2_kids: 9,
    family_3_plus: 12,
  };

  const extraByStability: Record<JobStabilityProfile, number> = {
    stable: 0,
    moderate: 2,
    freelance: 3,
  };

  const recommendedMonths = Math.min(12, baseByDependents[params.dependents] + extraByStability[params.jobStability]);
  const minMonths = Math.max(3, recommendedMonths - 3);
  const maxMonths = Math.min(15, recommendedMonths + 3);

  const targetAmount = Math.round(core * recommendedMonths);
  const saved = Math.max(0, params.currentSaved || 0);
  const gapAmount = Math.max(0, targetAmount - saved);
  const progressPercent = targetAmount > 0 ? Math.min(100, Math.round((saved / targetAmount) * 100)) : 100;
  const saveRate = Math.max(0, params.monthlySavingAbility || 0);
  const monthsToReach = gapAmount === 0 ? 0 : saveRate > 0 ? Math.ceil(gapAmount / saveRate) : null;

  const allocations = [
    {
      name: 'Tabungan Likuid / Bank Digital',
      percent: 30,
      amount: Math.round(targetAmount * 0.3),
      note: 'Siap tarik instan 24/7 untuk kondisi mendadak',
    },
    {
      name: 'Reksa Dana Pasar Uang (RDPU)',
      percent: 50,
      amount: Math.round(targetAmount * 0.5),
      note: 'Imbal hasil stabil di atas bunga tabungan & cair T+1/T+2',
    },
    {
      name: 'Deposito / SBN Ritel Likuid',
      percent: 20,
      amount: Math.round(targetAmount * 0.2),
      note: 'Cadangan lapis kedua dengan imbal hasil lebih optimal',
    },
  ];

  return {
    monthlyCoreNeed: core,
    recommendedMonths,
    minMonths,
    maxMonths,
    targetAmount,
    gapAmount,
    progressPercent,
    monthsToReach,
    allocations,
  };
}

// =========================================================
// 4. CICILAN KPR & AMORTISASI (FIXED VS FLOATING)
// =========================================================
export interface KprYearRow {
  year: number;
  label: string;
  phase: 'Fixed' | 'Floating';
  monthlyInstallment: number;
  principalPaidYear: number;
  interestPaidYear: number;
  remainingBalance: number;
}

export interface KprResult {
  loanAmount: number;
  downPaymentAmount: number;
  fixedMonthlyPayment: number;
  floatingMonthlyPayment: number;
  totalInterest: number;
  totalPayment: number;
  interestRatioPercent: number;
  schedule: KprYearRow[];
}

function annuityPayment(principal: number, monthlyRate: number, totalMonths: number): number {
  if (totalMonths <= 0 || principal <= 0) return 0;
  if (monthlyRate <= 0) return principal / totalMonths;
  const factor = Math.pow(1 + monthlyRate, totalMonths);
  return (principal * monthlyRate * factor) / (factor - 1);
}

export function calculateKprAmortization(params: {
  propertyPrice: number;
  downPaymentPercent: number;
  tenorYears: number;
  fixedRatePercent: number;
  fixedYears: number;
  floatingRatePercent: number;
}): KprResult {
  const price = Math.max(0, params.propertyPrice || 0);
  const dpPct = Math.max(0, Math.min(90, params.downPaymentPercent || 0));
  const downPaymentAmount = Math.round(price * (dpPct / 100));
  const loanAmount = Math.max(0, price - downPaymentAmount);

  const tenorYears = Math.max(1, Math.min(35, Math.round(params.tenorYears || 15)));
  const totalMonths = tenorYears * 12;
  const fixedYears = Math.max(0, Math.min(tenorYears, Math.round(params.fixedYears || 0)));
  const fixedMonths = fixedYears * 12;

  const fixedMonthlyRate = Math.max(0, params.fixedRatePercent || 0) / 100 / 12;
  const floatingMonthlyRate = Math.max(0, params.floatingRatePercent || 0) / 100 / 12;

  const fixedMonthlyPayment =
    fixedMonths > 0
      ? annuityPayment(loanAmount, fixedMonthlyRate, totalMonths)
      : annuityPayment(loanAmount, floatingMonthlyRate, totalMonths);

  let remaining = loanAmount;
  let floatingMonthlyPayment = fixedMonthlyPayment;
  let totalInterest = 0;
  const schedule: KprYearRow[] = [];

  for (let y = 1; y <= tenorYears; y++) {
    let principalYear = 0;
    let interestYear = 0;
    let currentPayment = fixedMonthlyPayment;
    let phase: 'Fixed' | 'Floating' = y <= fixedYears ? 'Fixed' : 'Floating';

    for (let m = 1; m <= 12; m++) {
      const monthIndex = (y - 1) * 12 + m;
      const isFloating = monthIndex > fixedMonths;
      if (isFloating && monthIndex === fixedMonths + 1) {
        const remMonths = totalMonths - fixedMonths;
        floatingMonthlyPayment = annuityPayment(remaining, floatingMonthlyRate, remMonths);
      }
      const rate = isFloating ? floatingMonthlyRate : fixedMonthlyRate;
      currentPayment = isFloating ? floatingMonthlyPayment : fixedMonthlyPayment;
      phase = isFloating ? 'Floating' : 'Fixed';

      const interest = remaining * rate;
      let principal = currentPayment - interest;
      if (principal > remaining) {
        principal = remaining;
      }
      remaining = Math.max(0, remaining - principal);
      principalYear += principal;
      interestYear += interest;
      totalInterest += interest;
    }

    schedule.push({
      year: y,
      label: `Thn ${y}`,
      phase,
      monthlyInstallment: Math.round(currentPayment),
      principalPaidYear: Math.round(principalYear),
      interestPaidYear: Math.round(interestYear),
      remainingBalance: Math.round(remaining),
    });
  }

  const totalPayment = Math.round(loanAmount + totalInterest);

  return {
    loanAmount: Math.round(loanAmount),
    downPaymentAmount,
    fixedMonthlyPayment: Math.round(fixedMonthlyPayment),
    floatingMonthlyPayment: Math.round(floatingMonthlyPayment),
    totalInterest: Math.round(totalInterest),
    totalPayment,
    interestRatioPercent: totalPayment > 0 ? Math.round((totalInterest / totalPayment) * 100) : 0,
    schedule,
  };
}

// =========================================================
// 5. PELUNASAN UTANG (SNOWBALL VS AVALANCHE)
// =========================================================
export interface DebtItemInput {
  id: string;
  name: string;
  balance: number;
  annualRatePercent: number;
  minPayment: number;
}

export interface DebtStrategyResult {
  months: number;
  totalInterest: number;
  totalPaid: number;
  payoffOrder: Array<{ name: string; payoffMonth: number }>;
  monthlyBalances: Array<{ month: number; balance: number }>;
  capped: boolean;
}

export interface DebtComparisonResult {
  totalDebt: number;
  totalMinPayment: number;
  avalanche: DebtStrategyResult;
  snowball: DebtStrategyResult;
  interestSavedByAvalanche: number;
  monthsSavedByAvalanche: number;
  chartData: Array<{ month: number; label: string; Avalanche: number; Snowball: number }>;
}

function simulateDebtStrategy(
  debts: DebtItemInput[],
  extraBudget: number,
  strategy: 'avalanche' | 'snowball',
): DebtStrategyResult {
  const MAX_MONTHS = 360;
  const active = debts
    .filter((d) => d.balance > 0)
    .map((d) => ({
      name: d.name.trim() || 'Utang',
      balance: Math.max(0, d.balance),
      monthlyRate: Math.max(0, d.annualRatePercent) / 100 / 12,
      minPayment: Math.max(0, d.minPayment),
      paidOffMonth: 0,
    }));

  if (active.length === 0) {
    return {
      months: 0,
      totalInterest: 0,
      totalPaid: 0,
      payoffOrder: [],
      monthlyBalances: [{ month: 0, balance: 0 }],
      capped: false,
    };
  }

  const baseMonthlyBudget =
    active.reduce((s, d) => s + d.minPayment, 0) + Math.max(0, extraBudget || 0);

  let month = 0;
  let totalInterest = 0;
  let totalPaid = 0;
  const payoffOrder: Array<{ name: string; payoffMonth: number }> = [];
  const monthlyBalances: Array<{ month: number; balance: number }> = [
    { month: 0, balance: Math.round(active.reduce((s, d) => s + d.balance, 0)) },
  ];

  while (active.some((d) => d.balance > 1) && month < MAX_MONTHS) {
    month += 1;

    // 1. Accrue monthly interest
    for (const d of active) {
      if (d.balance <= 0) continue;
      const interest = d.balance * d.monthlyRate;
      d.balance += interest;
      totalInterest += interest;
    }

    // 2. Pay minimum payments first
    let remainingBudget = baseMonthlyBudget;
    for (const d of active) {
      if (d.balance <= 0) continue;
      const pay = Math.min(d.balance, d.minPayment);
      d.balance -= pay;
      remainingBudget -= pay;
      totalPaid += pay;
      if (d.balance <= 1 && d.paidOffMonth === 0) {
        d.balance = 0;
        d.paidOffMonth = month;
        payoffOrder.push({ name: d.name, payoffMonth: month });
      }
    }

    // 3. Direct surplus budget according to Avalanche (highest rate) or Snowball (smallest balance)
    const prioritized = active
      .filter((d) => d.balance > 0)
      .sort((a, b) =>
        strategy === 'avalanche' ? b.monthlyRate - a.monthlyRate : a.balance - b.balance,
      );

    for (const d of prioritized) {
      if (remainingBudget <= 0) break;
      const extraPay = Math.min(d.balance, remainingBudget);
      d.balance -= extraPay;
      remainingBudget -= extraPay;
      totalPaid += extraPay;
      if (d.balance <= 1 && d.paidOffMonth === 0) {
        d.balance = 0;
        d.paidOffMonth = month;
        payoffOrder.push({ name: d.name, payoffMonth: month });
      }
    }

    monthlyBalances.push({
      month,
      balance: Math.round(active.reduce((s, d) => s + d.balance, 0)),
    });
  }

  return {
    months: month,
    totalInterest: Math.round(totalInterest),
    totalPaid: Math.round(totalPaid),
    payoffOrder,
    monthlyBalances,
    capped: month >= MAX_MONTHS && active.some((d) => d.balance > 1),
  };
}

export function calculateDebtPayoff(
  debts: DebtItemInput[],
  extraMonthlyBudget: number,
): DebtComparisonResult {
  const avalanche = simulateDebtStrategy(debts, extraMonthlyBudget, 'avalanche');
  const snowball = simulateDebtStrategy(debts, extraMonthlyBudget, 'snowball');
  const maxMonth = Math.max(avalanche.months, snowball.months, 1);

  const step = maxMonth > 36 ? Math.ceil(maxMonth / 24) : 1;
  const chartData: DebtComparisonResult['chartData'] = [];
  for (let m = 0; m <= maxMonth; m += step) {
    const av = avalanche.monthlyBalances[Math.min(m, avalanche.monthlyBalances.length - 1)]?.balance ?? 0;
    const sn = snowball.monthlyBalances[Math.min(m, snowball.monthlyBalances.length - 1)]?.balance ?? 0;
    chartData.push({
      month: m,
      label: m === 0 ? 'Awal' : `Bln ${m}`,
      Avalanche: av,
      Snowball: sn,
    });
  }
  if (chartData[chartData.length - 1]?.month !== maxMonth) {
    chartData.push({
      month: maxMonth,
      label: `Bln ${maxMonth}`,
      Avalanche: avalanche.monthlyBalances[avalanche.monthlyBalances.length - 1]?.balance ?? 0,
      Snowball: snowball.monthlyBalances[snowball.monthlyBalances.length - 1]?.balance ?? 0,
    });
  }

  return {
    totalDebt: Math.round(debts.reduce((s, d) => s + Math.max(0, d.balance || 0), 0)),
    totalMinPayment: Math.round(debts.reduce((s, d) => s + Math.max(0, d.minPayment || 0), 0)),
    avalanche,
    snowball,
    interestSavedByAvalanche: Math.max(0, snowball.totalInterest - avalanche.totalInterest),
    monthsSavedByAvalanche: Math.max(0, snowball.months - avalanche.months),
    chartData,
  };
}

// =========================================================
// 6. DAMPAK INFLASI NILAI UANG
// =========================================================
export interface InflationYearRow {
  year: number;
  label: string;
  purchasingPower: number;
  requiredNominal: number;
}

export interface InflationResult {
  futurePurchasingPower: number;
  requiredFutureNominal: number;
  valueLost: number;
  erosionPercent: number;
  schedule: InflationYearRow[];
}

export function calculateInflation(params: {
  amount: number;
  annualInflationPercent: number;
  years: number;
}): InflationResult {
  const amount = Math.max(0, params.amount || 0);
  const rate = Math.max(0, params.annualInflationPercent || 0) / 100;
  const years = Math.max(1, Math.min(50, Math.round(params.years || 1)));

  const schedule: InflationYearRow[] = [];
  for (let y = 0; y <= years; y++) {
    const factor = Math.pow(1 + rate, y);
    schedule.push({
      year: y,
      label: y === 0 ? 'Saat ini' : `Thn ${y}`,
      purchasingPower: Math.round(amount / factor),
      requiredNominal: Math.round(amount * factor),
    });
  }

  const last = schedule[schedule.length - 1];
  const valueLost = Math.max(0, amount - last.purchasingPower);
  const erosionPercent = amount > 0 ? Math.round((valueLost / amount) * 1000) / 10 : 0;

  return {
    futurePurchasingPower: last.purchasingPower,
    requiredFutureNominal: last.requiredNominal,
    valueLost,
    erosionPercent,
    schedule,
  };
}

// =========================================================
// 7. KALKULATOR ZAKAT (PENGHASILAN & MAAL)
// =========================================================
export interface ZakatResult {
  nisabYearly: number;
  nisabMonthly: number;
  netZakatableAmount: number;
  isWajib: boolean;
  zakatAmount: number;
  zakatYearlyEquivalent: number;
  shortfallToNisab: number;
}

export function calculateZakat(params: {
  mode: 'penghasilan' | 'maal';
  goldPricePerGram: number;
  monthlyIncome: number;
  monthlyBonus: number;
  monthlyBasicDebt: number;
  maalSavings: number;
  maalGoldAndInvestments: number;
  maalShortTermDebt: number;
}): ZakatResult {
  const goldPrice = Math.max(100_000, params.goldPricePerGram || 1_750_000);
  const nisabYearly = Math.round(85 * goldPrice);
  const nisabMonthly = Math.round(nisabYearly / 12);

  if (params.mode === 'penghasilan') {
    const netMonthly = Math.max(
      0,
      (params.monthlyIncome || 0) + (params.monthlyBonus || 0) - (params.monthlyBasicDebt || 0),
    );
    const isWajib = netMonthly >= nisabMonthly;
    const zakatAmount = isWajib ? Math.round(netMonthly * 0.025) : 0;
    return {
      nisabYearly,
      nisabMonthly,
      netZakatableAmount: Math.round(netMonthly),
      isWajib,
      zakatAmount,
      zakatYearlyEquivalent: zakatAmount * 12,
      shortfallToNisab: Math.max(0, nisabMonthly - netMonthly),
    };
  }

  const netMaal = Math.max(
    0,
    (params.maalSavings || 0) + (params.maalGoldAndInvestments || 0) - (params.maalShortTermDebt || 0),
  );
  const isWajib = netMaal >= nisabYearly;
  const zakatAmount = isWajib ? Math.round(netMaal * 0.025) : 0;

  return {
    nisabYearly,
    nisabMonthly,
    netZakatableAmount: Math.round(netMaal),
    isWajib,
    zakatAmount,
    zakatYearlyEquivalent: zakatAmount,
    shortfallToNisab: Math.max(0, nisabYearly - netMaal),
  };
}

// =========================================================
// 8. KALKULATOR FIRE (FINANCIAL INDEPENDENCE, RETIRE EARLY)
// =========================================================
export interface FireYearRow {
  age: number;
  year: number;
  label: string;
  portfolio: number;
  fireTarget: number;
}

export interface FireResult {
  fireNumberToday: number;
  leanFireNumber: number;
  fatFireNumber: number;
  currentProgressPercent: number;
  yearsToFire: number | null;
  fireAge: number | null;
  realReturnPercent: number;
  schedule: FireYearRow[];
}

export function calculateFire(params: {
  currentAge: number;
  monthlyExpense: number;
  currentPortfolio: number;
  monthlyInvestment: number;
  expectedReturnPercent: number;
  inflationPercent: number;
  safeWithdrawalPercent: number;
}): FireResult {
  const age = Math.max(15, Math.min(80, Math.round(params.currentAge || 25)));
  const annualExpense = Math.max(0, (params.monthlyExpense || 0) * 12);
  const swr = Math.max(2, Math.min(10, params.safeWithdrawalPercent || 4)) / 100;

  const fireNumberToday = Math.round(annualExpense / swr);
  const leanFireNumber = Math.round(fireNumberToday * 0.75);
  const fatFireNumber = Math.round(fireNumberToday * 1.5);

  const nomReturn = Math.max(0, params.expectedReturnPercent || 0) / 100;
  const infl = Math.max(0, params.inflationPercent || 0) / 100;
  const realReturn = (1 + nomReturn) / (1 + infl) - 1;
  const monthlyRealRate = realReturn / 12;

  let portfolio = Math.max(0, params.currentPortfolio || 0);
  const monthlyInv = Math.max(0, params.monthlyInvestment || 0);

  let yearsToFire: number | null = portfolio >= fireNumberToday && fireNumberToday > 0 ? 0 : null;
  const schedule: FireYearRow[] = [
    {
      age,
      year: 0,
      label: `${age} thn`,
      portfolio: Math.round(portfolio),
      fireTarget: fireNumberToday,
    },
  ];

  const MAX_YEARS = 45;
  for (let y = 1; y <= MAX_YEARS; y++) {
    for (let m = 1; m <= 12; m++) {
      portfolio = (portfolio + monthlyInv) * (1 + monthlyRealRate);
    }
    if (yearsToFire === null && fireNumberToday > 0 && portfolio >= fireNumberToday) {
      yearsToFire = y;
    }
    schedule.push({
      age: age + y,
      year: y,
      label: `${age + y} thn`,
      portfolio: Math.round(portfolio),
      fireTarget: fireNumberToday,
    });
    if (yearsToFire !== null && y >= yearsToFire + 4 && y >= 15) {
      break;
    }
  }

  return {
    fireNumberToday,
    leanFireNumber,
    fatFireNumber,
    currentProgressPercent:
      fireNumberToday > 0
        ? Math.min(100, Math.round((Math.max(0, params.currentPortfolio || 0) / fireNumberToday) * 100))
        : 0,
    yearsToFire,
    fireAge: yearsToFire !== null ? age + yearsToFire : null,
    realReturnPercent: Math.round(realReturn * 1000) / 10,
    schedule,
  };
}
