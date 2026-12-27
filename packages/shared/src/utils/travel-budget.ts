import Decimal from 'decimal.js';
import type {
  TravelExpenseCategory,
  TravelExpenseSplitItem,
  TravelParticipant,
  TravelPaymentMethod,
  TravelSplitType,
  TravelTripStatus,
} from '../schemas/travel.schema';
import { formatCurrency, toDecimal, toFixedMoneyString } from './money';

export interface TravelCategoryMeta {
  id: TravelExpenseCategory;
  label: string;
  color: string;
  emoji: string;
}

export const TRAVEL_CATEGORY_LIST: readonly TravelCategoryMeta[] = [
  { id: 'FLIGHT', label: 'Penerbangan', color: '#2528D0', emoji: '✈️' },
  { id: 'ACCOMMODATION', label: 'Penginapan', color: '#7C3AED', emoji: '🏨' },
  { id: 'FOOD', label: 'Makan & Minum', color: '#F59E0B', emoji: '🍜' },
  { id: 'TRANSPORT', label: 'Transportasi', color: '#0EA5E9', emoji: '🚆' },
  { id: 'ACTIVITIES', label: 'Tiket & Wisata', color: '#10B981', emoji: '🎟️' },
  { id: 'SHOPPING', label: 'Belanja & Oleh-Oleh', color: '#EC4899', emoji: '🛍️' },
  { id: 'CONNECTIVITY', label: 'SIM / eSIM & WiFi', color: '#6366F1', emoji: '📶' },
  { id: 'INSURANCE_VISA', label: 'Visa & Asuransi', color: '#14B8A6', emoji: '🛂' },
  { id: 'OTHER', label: 'Lainnya', color: '#64748B', emoji: '🧾' },
] as const;

export const TRAVEL_CATEGORY_MAP: Record<TravelExpenseCategory, TravelCategoryMeta> =
  Object.fromEntries(TRAVEL_CATEGORY_LIST.map((c) => [c.id, c])) as Record<
    TravelExpenseCategory,
    TravelCategoryMeta
  >;

export const TRAVEL_PAYMENT_METHOD_LABELS: Record<TravelPaymentMethod, string> = {
  CASH: 'Tunai (Cash)',
  CARD: 'Kartu (Debit/Kredit)',
  EWALLET: 'E-Wallet / QRIS',
  TRANSFER: 'Transfer Bank',
};

export interface TravelExpenseRecord {
  id: string;
  title: string;
  category: TravelExpenseCategory;
  amount: string;
  currency: string;
  exchangeRate: string;
  homeAmount: string;
  isCustomRate: boolean;
  date: string; // YYYY-MM-DD or ISO
  spreadDays: number;
  paymentMethod: TravelPaymentMethod;
  country?: string | null;
  location?: string | null;
  note?: string | null;
  receiptSummary?: string | null;
  paidByParticipantId: string;
  splitType: TravelSplitType;
  splits: TravelExpenseSplitItem[];
  itineraryItemId?: string | null;
  linkedTransactionId?: string | null;
}

export interface TravelItineraryRecord {
  id: string;
  dayNumber: number;
  date?: string | null;
  title: string;
  category: TravelExpenseCategory;
  location?: string | null;
  plannedAmount: string;
  currency: string;
  exchangeRate: string;
  plannedHomeAmount: string;
  note?: string | null;
  isRealized: boolean;
}

export interface TravelSettlementRecord {
  id: string;
  fromParticipantId: string;
  toParticipantId: string;
  amount: string;
  date: string;
  note?: string | null;
}

export interface TravelTripRecord {
  id: string;
  name: string;
  destination: string;
  countries: string[];
  startDate: string;
  endDate: string;
  homeCurrency: string;
  defaultLocalCurrency: string;
  totalBudget: string;
  dailyBudget?: string | null;
  cashPocketInitial: string;
  cashPocketCurrency: string;
  status: TravelTripStatus;
  participants: TravelParticipant[];
  coverEmoji: string;
  color: string;
  note?: string | null;
  expenses: TravelExpenseRecord[];
  itinerary: TravelItineraryRecord[];
  settlements: TravelSettlementRecord[];
}

export interface DailySpendPoint {
  isoDate: string;
  dayNumber: number;
  label: string;
  spreadAmount: number;
  rawAmount: number;
  dailyBudgetTarget: number;
  overBudget: boolean;
}

export interface CategoryBreakdownItem {
  category: TravelExpenseCategory;
  label: string;
  color: string;
  emoji: string;
  spent: number;
  planned: number;
  percentage: number;
  count: number;
}

export interface CountryBreakdownItem {
  country: string;
  spent: number;
  percentage: number;
  count: number;
}

export interface PaymentPocketSummary {
  method: TravelPaymentMethod;
  label: string;
  spentHome: number;
  percentage: number;
  count: number;
  cashPocket?: {
    currency: string;
    initialLocal: number;
    spentLocal: number;
    remainingLocal: number;
    percentageUsed: number;
  };
}

export interface ParticipantBalance {
  participantId: string;
  name: string;
  isSelf: boolean;
  totalPaid: number;
  totalOwed: number;
  settlementsSent: number;
  settlementsReceived: number;
  /** Positif = berhak menerima uang; Negatif = harus membayar */
  netBalance: number;
}

export interface SimplifiedTransfer {
  fromParticipantId: string;
  fromName: string;
  toParticipantId: string;
  toName: string;
  amount: number;
}

export interface ItineraryDayComparison {
  dayNumber: number;
  isoDate: string;
  plannedHome: number;
  actualHome: number;
  varianceHome: number; // planned - actual (positif = hemat)
  items: Array<TravelItineraryRecord & { actualLinkedHome: number }>;
}

export interface TravelTripAnalytics {
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  totalBudget: number;
  totalSpent: number;
  remainingBudget: number;
  budgetPercentage: number;
  budgetLevel: 'OK' | 'WARNING_80' | 'EXCEEDED_100';
  plannedDailyBudget: number;
  /** Dynamic daily allowance based on remaining budget / remaining days (TravelSpend) */
  dynamicDailyBudget: number;
  averageDailySpend: number;
  todaySpend: number;
  totalPlannedItinerary: number;
  itineraryVariance: number;
  dailySeries: DailySpendPoint[];
  categoryBreakdown: CategoryBreakdownItem[];
  countryBreakdown: CountryBreakdownItem[];
  paymentPockets: PaymentPocketSummary[];
  participantBalances: ParticipantBalance[];
  simplifiedTransfers: SimplifiedTransfer[];
  itineraryByDay: ItineraryDayComparison[];
  whatsappSplitSummary: string;
}

function toIsoDay(input: string | Date): string {
  if (input instanceof Date) return input.toISOString().slice(0, 10);
  return String(input).slice(0, 10);
}

function addDaysIso(isoDay: string, offset: number): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offset));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = Date.parse(`${toIsoDay(startIso)}T00:00:00Z`);
  const e = Date.parse(`${toIsoDay(endIso)}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
}

export function convertToHomeAmount(amount: string | number, exchangeRate: string | number): string {
  return toFixedMoneyString(toDecimal(amount).times(toDecimal(exchangeRate)));
}

/**
 * Menghitung porsi per peserta (dalam homeCurrency) untuk satu pengeluaran travel.
 * Mendukung 4 metode Tricount + subgroup Splitwise (hanya peserta dalam `splits`).
 */
export function resolveExpenseShares(
  expense: Pick<
    TravelExpenseRecord,
    'homeAmount' | 'paidByParticipantId' | 'splitType' | 'splits'
  >,
  participants: TravelParticipant[],
): Record<string, number> {
  const total = toDecimal(expense.homeAmount);
  if (total.lte(0)) return {};

  const fallbackParticipantId =
    expense.paidByParticipantId || participants[0]?.id || 'self';

  if (expense.splitType === 'NONE' || participants.length <= 1) {
    return { [fallbackParticipantId]: total.toDecimalPlaces(2).toNumber() };
  }

  const activeSplits: TravelExpenseSplitItem[] =
    expense.splits.length > 0
      ? expense.splits
      : participants.map((p) => ({ participantId: p.id }));

  const sharesMap: Record<string, number> = {};

  if (expense.splitType === 'EQUAL') {
    const count = activeSplits.length;
    if (count === 0) return { [fallbackParticipantId]: total.toDecimalPlaces(2).toNumber() };
    const perPerson = total.dividedBy(count).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    let distributed = new Decimal(0);
    activeSplits.forEach((s, idx) => {
      if (idx === count - 1) {
        const rem = total.minus(distributed).toDecimalPlaces(2);
        sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + rem.toNumber();
      } else {
        distributed = distributed.plus(perPerson);
        sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + perPerson.toNumber();
      }
    });
    return sharesMap;
  }

  if (expense.splitType === 'EXACT') {
    const sumExact = activeSplits.reduce(
      (acc, s) => acc.plus(toDecimal(s.amount ?? 0)),
      new Decimal(0),
    );
    if (sumExact.lte(0)) {
      return resolveExpenseShares({ ...expense, splitType: 'EQUAL' }, participants);
    }
    // Proporsional terhadap total homeAmount jika nominal exact dimasukkan dalam mata uang lokal
    const scale = total.dividedBy(sumExact);
    let distributed = new Decimal(0);
    activeSplits.forEach((s, idx) => {
      if (idx === activeSplits.length - 1) {
        const rem = total.minus(distributed).toDecimalPlaces(2);
        sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + rem.toNumber();
      } else {
        const val = toDecimal(s.amount ?? 0).times(scale).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        distributed = distributed.plus(val);
        sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + val.toNumber();
      }
    });
    return sharesMap;
  }

  if (expense.splitType === 'PERCENTAGE') {
    const sumPct = activeSplits.reduce((acc, s) => acc + (Number(s.percentage) || 0), 0);
    if (sumPct <= 0) {
      return resolveExpenseShares({ ...expense, splitType: 'EQUAL' }, participants);
    }
    let distributed = new Decimal(0);
    activeSplits.forEach((s, idx) => {
      if (idx === activeSplits.length - 1) {
        const rem = total.minus(distributed).toDecimalPlaces(2);
        sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + rem.toNumber();
      } else {
        const ratio = (Number(s.percentage) || 0) / sumPct;
        const val = total.times(ratio).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
        distributed = distributed.plus(val);
        sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + val.toNumber();
      }
    });
    return sharesMap;
  }

  // SHARES
  const totalShares = activeSplits.reduce((acc, s) => acc + Math.max(0, Number(s.shares) || 0), 0);
  if (totalShares <= 0) {
    return resolveExpenseShares({ ...expense, splitType: 'EQUAL' }, participants);
  }
  let distributed = new Decimal(0);
  activeSplits.forEach((s, idx) => {
    if (idx === activeSplits.length - 1) {
      const rem = total.minus(distributed).toDecimalPlaces(2);
      sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + rem.toNumber();
    } else {
      const ratio = Math.max(0, Number(s.shares) || 0) / totalShares;
      const val = total.times(ratio).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      distributed = distributed.plus(val);
      sharesMap[s.participantId] = (sharesMap[s.participantId] ?? 0) + val.toNumber();
    }
  });
  return sharesMap;
}

/**
 * Algoritma penyederhanaan utang (Tricount + Splitwise):
 * Menghasilkan daftar transfer minimum agar semua saldo bersih peserta menjadi 0.
 */
export function simplifyGroupDebts(balances: ParticipantBalance[]): SimplifiedTransfer[] {
  const debtors = balances
    .filter((b) => b.netBalance < -0.01)
    .map((b) => ({ id: b.participantId, name: b.name, amount: Math.abs(b.netBalance) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = balances
    .filter((b) => b.netBalance > 0.01)
    .map((b) => ({ id: b.participantId, name: b.name, amount: b.netBalance }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: SimplifiedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const settled = Math.min(d.amount, c.amount);
    const rounded = Math.round(settled * 100) / 100;

    if (rounded > 0.01) {
      transfers.push({
        fromParticipantId: d.id,
        fromName: d.name,
        toParticipantId: c.id,
        toName: c.name,
        amount: rounded,
      });
    }

    d.amount = Math.round((d.amount - settled) * 100) / 100;
    c.amount = Math.round((c.amount - settled) * 100) / 100;

    if (d.amount <= 0.01) i += 1;
    if (c.amount <= 0.01) j += 1;
  }

  return transfers;
}

/**
 * Mesin analitik terpadu untuk satu perjalanan:
 * Menggabungkan TravelSpend (base) + Wanderlog + Tricount + Splitwise + Trabee Pocket.
 */
export function computeTravelTripAnalytics(
  trip: TravelTripRecord,
  referenceDate: Date = new Date(),
): TravelTripAnalytics {
  const startIso = toIsoDay(trip.startDate);
  const endIso = toIsoDay(trip.endDate);
  const todayIso = toIsoDay(referenceDate);
  const totalDays = diffDaysInclusive(startIso, endIso);

  let elapsedDays = 0;
  let remainingDays = totalDays;
  if (todayIso < startIso) {
    elapsedDays = 0;
    remainingDays = totalDays;
  } else if (todayIso > endIso) {
    elapsedDays = totalDays;
    remainingDays = 0;
  } else {
    elapsedDays = diffDaysInclusive(startIso, todayIso);
    remainingDays = Math.max(1, totalDays - elapsedDays + 1);
  }

  const totalBudget = Number(trip.totalBudget) || 0;
  const plannedDailyBudget =
    trip.dailyBudget && Number(trip.dailyBudget) > 0
      ? Number(trip.dailyBudget)
      : totalBudget / totalDays;

  const totalSpentDec = trip.expenses.reduce(
    (acc, exp) => acc.plus(toDecimal(exp.homeAmount)),
    new Decimal(0),
  );
  const totalSpent = totalSpentDec.toDecimalPlaces(2).toNumber();
  const remainingBudget = Math.round((totalBudget - totalSpent) * 100) / 100;
  const budgetPercentage =
    totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 10000) / 100 : 0;

  let budgetLevel: 'OK' | 'WARNING_80' | 'EXCEEDED_100' = 'OK';
  if (budgetPercentage >= 100) budgetLevel = 'EXCEEDED_100';
  else if (budgetPercentage >= 80) budgetLevel = 'WARNING_80';

  const dynamicDailyBudget =
    remainingDays > 0 ? Math.max(0, Math.round((remainingBudget / remainingDays) * 100) / 100) : 0;
  const activeElapsed = Math.max(1, elapsedDays || 1);
  const averageDailySpend = Math.round((totalSpent / activeElapsed) * 100) / 100;

  // 1. Multi-Day Expense Spreading (TravelSpend)
  const spreadByDay = new Map<string, number>();
  const rawByDay = new Map<string, number>();

  for (const exp of trip.expenses) {
    const expIso = toIsoDay(exp.date);
    const homeVal = Number(exp.homeAmount) || 0;
    rawByDay.set(expIso, (rawByDay.get(expIso) ?? 0) + homeVal);

    const spread = Math.max(1, Math.min(60, exp.spreadDays || 1));
    const perDay = homeVal / spread;
    for (let offset = 0; offset < spread; offset += 1) {
      const dayKey = addDaysIso(expIso, offset);
      spreadByDay.set(dayKey, (spreadByDay.get(dayKey) ?? 0) + perDay);
    }
  }

  const dailySeries: DailySpendPoint[] = [];
  for (let i = 0; i < totalDays; i += 1) {
    const iso = addDaysIso(startIso, i);
    const spreadAmt = Math.round((spreadByDay.get(iso) ?? 0) * 100) / 100;
    const rawAmt = Math.round((rawByDay.get(iso) ?? 0) * 100) / 100;
    dailySeries.push({
      isoDate: iso,
      dayNumber: i + 1,
      label: `H${i + 1}`,
      spreadAmount: spreadAmt,
      rawAmount: rawAmt,
      dailyBudgetTarget: Math.round(plannedDailyBudget * 100) / 100,
      overBudget: spreadAmt > plannedDailyBudget && plannedDailyBudget > 0,
    });
  }

  const todaySpend = Math.round((spreadByDay.get(todayIso) ?? 0) * 100) / 100;

  // 2. Category Breakdown (TravelSpend + Planned vs Actual from Wanderlog)
  const catSpent = new Map<TravelExpenseCategory, { spent: number; count: number }>();
  const catPlanned = new Map<TravelExpenseCategory, number>();
  for (const exp of trip.expenses) {
    const prev = catSpent.get(exp.category) ?? { spent: 0, count: 0 };
    catSpent.set(exp.category, {
      spent: prev.spent + (Number(exp.homeAmount) || 0),
      count: prev.count + 1,
    });
  }
  for (const item of trip.itinerary) {
    catPlanned.set(
      item.category,
      (catPlanned.get(item.category) ?? 0) + (Number(item.plannedHomeAmount) || 0),
    );
  }

  const categoryBreakdown: CategoryBreakdownItem[] = TRAVEL_CATEGORY_LIST.map((meta) => {
    const entry = catSpent.get(meta.id) ?? { spent: 0, count: 0 };
    const planned = Math.round((catPlanned.get(meta.id) ?? 0) * 100) / 100;
    const spent = Math.round(entry.spent * 100) / 100;
    return {
      category: meta.id,
      label: meta.label,
      color: meta.color,
      emoji: meta.emoji,
      spent,
      planned,
      percentage: totalSpent > 0 ? Math.round((spent / totalSpent) * 1000) / 10 : 0,
      count: entry.count,
    };
  })
    .filter((c) => c.spent > 0 || c.planned > 0)
    .sort((a, b) => b.spent - a.spent || b.planned - a.planned);

  // 3. Country Breakdown (TravelSpend)
  const countryMap = new Map<string, { spent: number; count: number }>();
  const defaultCountry = trip.countries[0] || trip.destination || 'Lainnya';
  for (const exp of trip.expenses) {
    const key = exp.country?.trim() || defaultCountry;
    const prev = countryMap.get(key) ?? { spent: 0, count: 0 };
    countryMap.set(key, {
      spent: prev.spent + (Number(exp.homeAmount) || 0),
      count: prev.count + 1,
    });
  }
  const countryBreakdown: CountryBreakdownItem[] = Array.from(countryMap.entries())
    .map(([country, data]) => ({
      country,
      spent: Math.round(data.spent * 100) / 100,
      percentage: totalSpent > 0 ? Math.round((data.spent / totalSpent) * 1000) / 10 : 0,
      count: data.count,
    }))
    .sort((a, b) => b.spent - a.spent);

  // 4. Payment Method & Cash Pocket Tracking (Trabee Pocket)
  const pocketMethods: TravelPaymentMethod[] = ['CASH', 'CARD', 'EWALLET', 'TRANSFER'];
  const cashPocketInitial = Number(trip.cashPocketInitial) || 0;
  const cashPocketCurrency = trip.cashPocketCurrency || trip.defaultLocalCurrency || trip.homeCurrency;
  let cashSpentLocal = 0;

  const paymentPockets: PaymentPocketSummary[] = pocketMethods.map((method) => {
    const matching = trip.expenses.filter((e) => e.paymentMethod === method);
    const spentHome = Math.round(
      matching.reduce((acc, e) => acc + (Number(e.homeAmount) || 0), 0) * 100,
    ) / 100;

    if (method === 'CASH') {
      cashSpentLocal = matching
        .filter((e) => e.currency.toUpperCase() === cashPocketCurrency.toUpperCase())
        .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
      cashSpentLocal = Math.round(cashSpentLocal * 100) / 100;
    }

    const pocket: PaymentPocketSummary = {
      method,
      label: TRAVEL_PAYMENT_METHOD_LABELS[method],
      spentHome,
      percentage: totalSpent > 0 ? Math.round((spentHome / totalSpent) * 1000) / 10 : 0,
      count: matching.length,
    };

    if (method === 'CASH' && cashPocketInitial > 0) {
      const remainingLocal = Math.round((cashPocketInitial - cashSpentLocal) * 100) / 100;
      pocket.cashPocket = {
        currency: cashPocketCurrency,
        initialLocal: cashPocketInitial,
        spentLocal: cashSpentLocal,
        remainingLocal,
        percentageUsed: Math.round((cashSpentLocal / cashPocketInitial) * 1000) / 10,
      };
    }
    return pocket;
  });

  // 5. Itinerary Planned vs Actual per Day (Wanderlog)
  const totalPlannedItinerary =
    Math.round(
      trip.itinerary.reduce((acc, it) => acc + (Number(it.plannedHomeAmount) || 0), 0) * 100,
    ) / 100;
  const itineraryVariance = Math.round((totalPlannedItinerary - totalSpent) * 100) / 100;

  const expensesByItineraryId = new Map<string, number>();
  for (const exp of trip.expenses) {
    if (exp.itineraryItemId) {
      expensesByItineraryId.set(
        exp.itineraryItemId,
        (expensesByItineraryId.get(exp.itineraryItemId) ?? 0) + (Number(exp.homeAmount) || 0),
      );
    }
  }

  const maxDayFromItinerary = trip.itinerary.reduce((m, it) => Math.max(m, it.dayNumber), 0);
  const itineraryDayCount = Math.max(totalDays, maxDayFromItinerary);
  const itineraryByDay: ItineraryDayComparison[] = [];

  for (let day = 1; day <= itineraryDayCount; day += 1) {
    const isoDate = addDaysIso(startIso, day - 1);
    const dayItems = trip.itinerary
      .filter((it) => it.dayNumber === day)
      .map((it) => ({
        ...it,
        actualLinkedHome: Math.round((expensesByItineraryId.get(it.id) ?? 0) * 100) / 100,
      }));
    const plannedHome =
      Math.round(dayItems.reduce((acc, it) => acc + (Number(it.plannedHomeAmount) || 0), 0) * 100) /
      100;
    const actualHome = Math.round((rawByDay.get(isoDate) ?? 0) * 100) / 100;
    itineraryByDay.push({
      dayNumber: day,
      isoDate,
      plannedHome,
      actualHome,
      varianceHome: Math.round((plannedHome - actualHome) * 100) / 100,
      items: dayItems,
    });
  }

  // 6. Group Split Balances, Subgroup Support & Debt Simplification (Tricount + Splitwise)
  const participants =
    trip.participants.length > 0
      ? trip.participants
      : [{ id: 'self', name: 'Saya', isSelf: true }];

  const balanceMap = new Map<string, ParticipantBalance>();
  for (const p of participants) {
    balanceMap.set(p.id, {
      participantId: p.id,
      name: p.name,
      isSelf: Boolean(p.isSelf),
      totalPaid: 0,
      totalOwed: 0,
      settlementsSent: 0,
      settlementsReceived: 0,
      netBalance: 0,
    });
  }

  for (const exp of trip.expenses) {
    if (exp.splitType === 'NONE') continue;
    const payer = balanceMap.get(exp.paidByParticipantId);
    if (payer) {
      payer.totalPaid = Math.round((payer.totalPaid + (Number(exp.homeAmount) || 0)) * 100) / 100;
    }
    const shares = resolveExpenseShares(exp, participants);
    for (const [pid, shareVal] of Object.entries(shares)) {
      const target = balanceMap.get(pid);
      if (target) {
        target.totalOwed = Math.round((target.totalOwed + shareVal) * 100) / 100;
      }
    }
  }

  for (const st of trip.settlements) {
    const amt = Number(st.amount) || 0;
    const sender = balanceMap.get(st.fromParticipantId);
    const receiver = balanceMap.get(st.toParticipantId);
    if (sender) {
      sender.settlementsSent = Math.round((sender.settlementsSent + amt) * 100) / 100;
    }
    if (receiver) {
      receiver.settlementsReceived = Math.round((receiver.settlementsReceived + amt) * 100) / 100;
    }
  }

  const participantBalances: ParticipantBalance[] = Array.from(balanceMap.values()).map((b) => ({
    ...b,
    // Paid + Sent settlements - Owed - Received settlements
    netBalance:
      Math.round((b.totalPaid + b.settlementsSent - b.totalOwed - b.settlementsReceived) * 100) /
      100,
  }));

  const simplifiedTransfers = simplifyGroupDebts(participantBalances);

  // WhatsApp friendly split settlement message
  const waLines: string[] = [
    `*Ringkasan Split Travel — ${trip.name}* ${trip.coverEmoji || ''}`.trim(),
    `Destinasi: ${trip.destination} (${startIso} s/d ${endIso})`,
    `Total Pengeluaran: ${formatCurrency(totalSpent, trip.homeCurrency)}`,
    '',
  ];
  if (simplifiedTransfers.length === 0) {
    waLines.push('Semua patungan sudah lunas / seimbang!');
  } else {
    waLines.push('*Rekomendasi Transfer Pelunasan (Minimal Transaksi):*');
    simplifiedTransfers.forEach((t, idx) => {
      waLines.push(
        `${idx + 1}. ${t.fromName} -> ${t.toName}: ${formatCurrency(t.amount, trip.homeCurrency)}`,
      );
    });
  }
  const whatsappSplitSummary = waLines.join('\n');

  return {
    totalDays,
    elapsedDays,
    remainingDays,
    totalBudget,
    totalSpent,
    remainingBudget,
    budgetPercentage,
    budgetLevel,
    plannedDailyBudget: Math.round(plannedDailyBudget * 100) / 100,
    dynamicDailyBudget,
    averageDailySpend,
    todaySpend,
    totalPlannedItinerary,
    itineraryVariance,
    dailySeries,
    categoryBreakdown,
    countryBreakdown,
    paymentPockets,
    participantBalances,
    simplifiedTransfers,
    itineraryByDay,
    whatsappSplitSummary,
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Menghasilkan konten CSV lengkap laporan perjalanan (fitur TravelSpend Export).
 */
export function buildTravelTripCsv(trip: TravelTripRecord): string {
  const participantNameMap = new Map(trip.participants.map((p) => [p.id, p.name]));
  const headers = [
    'Tanggal',
    'Judul',
    'Kategori',
    'Negara',
    'Lokasi',
    'Nominal Asal',
    'Mata Uang',
    'Kurs',
    'Kurs Manual',
    `Nominal (${trip.homeCurrency})`,
    'Sebar (Hari)',
    'Metode Bayar',
    'Dibayar Oleh',
    'Mode Split',
    'Catatan',
  ];

  const rows = trip.expenses
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => [
      toIsoDay(e.date),
      e.title,
      TRAVEL_CATEGORY_MAP[e.category]?.label ?? e.category,
      e.country ?? trip.countries[0] ?? '',
      e.location ?? '',
      e.amount,
      e.currency,
      e.exchangeRate,
      e.isCustomRate ? 'Ya' : 'Auto',
      e.homeAmount,
      e.spreadDays,
      TRAVEL_PAYMENT_METHOD_LABELS[e.paymentMethod] ?? e.paymentMethod,
      participantNameMap.get(e.paidByParticipantId) ?? e.paidByParticipantId,
      e.splitType,
      e.note ?? '',
    ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
