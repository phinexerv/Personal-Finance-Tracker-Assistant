'use client';

import {
  buildTravelTripCsv,
  computeTravelTripAnalytics,
  convertToHomeAmount,
  toFixedMoneyString,
  type CreateTravelExpenseInput,
  type CreateTravelItineraryItemInput,
  type CreateTravelSettlementInput,
  type CreateTravelTripInput,
  type TravelExpenseRecord,
  type TravelItineraryRecord,
  type TravelSettlementRecord,
  type TravelTripRecord,
  type UpdateTravelExpenseInput,
  type UpdateTravelItineraryItemInput,
  type UpdateTravelTripInput,
} from '@fintrack/shared';
import type { TravelTripWithAnalyticsDto } from '@fintrack/api-client';
import { apiClient } from '@/lib/api';

const LOCAL_TRIPS_KEY = 'fintrack_travel_trips_v1';

export type TravelSyncMode = 'cloud' | 'local';

export interface TravelLoadResult {
  trips: TravelTripWithAnalyticsDto[];
  mode: TravelSyncMode;
}

function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function enrichTrip(trip: TravelTripRecord): TravelTripWithAnalyticsDto {
  return {
    ...trip,
    analytics: computeTravelTripAnalytics(trip),
  };
}

function readLocalTrips(): TravelTripRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TravelTripRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalTrips(trips: TravelTripRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const stripped: TravelTripRecord[] = trips.map((t) => ({
      id: t.id,
      name: t.name,
      destination: t.destination,
      countries: t.countries,
      startDate: t.startDate,
      endDate: t.endDate,
      homeCurrency: t.homeCurrency,
      defaultLocalCurrency: t.defaultLocalCurrency,
      totalBudget: t.totalBudget,
      dailyBudget: t.dailyBudget,
      cashPocketInitial: t.cashPocketInitial,
      cashPocketCurrency: t.cashPocketCurrency,
      status: t.status,
      participants: t.participants,
      coverEmoji: t.coverEmoji,
      color: t.color,
      note: t.note,
      expenses: t.expenses,
      itinerary: t.itinerary,
      settlements: t.settlements,
    }));
    window.localStorage.setItem(LOCAL_TRIPS_KEY, JSON.stringify(stripped));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadTravelTrips(): Promise<TravelLoadResult> {
  try {
    const remote = await apiClient.getTravelTrips();
    writeLocalTrips(remote);
    return { trips: remote, mode: 'cloud' };
  } catch {
    const local = readLocalTrips().map(enrichTrip);
    return { trips: local, mode: 'local' };
  }
}

export async function saveNewTravelTrip(
  input: CreateTravelTripInput,
): Promise<{ trip: TravelTripWithAnalyticsDto; mode: TravelSyncMode }> {
  try {
    const created = await apiClient.createTravelTrip(input);
    const current = readLocalTrips().filter((t) => t.id !== created.id);
    writeLocalTrips([created, ...current]);
    return { trip: created, mode: 'cloud' };
  } catch {
    const localTrip: TravelTripRecord = {
      id: generateLocalId(),
      name: input.name,
      destination: input.destination,
      countries: input.countries.length > 0 ? input.countries : [input.destination],
      startDate: input.startDate.toISOString().slice(0, 10),
      endDate: input.endDate.toISOString().slice(0, 10),
      homeCurrency: input.homeCurrency,
      defaultLocalCurrency: input.defaultLocalCurrency,
      totalBudget: toFixedMoneyString(input.totalBudget),
      dailyBudget: input.dailyBudget ? toFixedMoneyString(input.dailyBudget) : null,
      cashPocketInitial: toFixedMoneyString(input.cashPocketInitial),
      cashPocketCurrency: input.cashPocketCurrency,
      status: input.status,
      participants: input.participants,
      coverEmoji: input.coverEmoji,
      color: input.color,
      note: input.note ?? null,
      expenses: [],
      itinerary: [],
      settlements: [],
    };
    const next = [localTrip, ...readLocalTrips()];
    writeLocalTrips(next);
    return { trip: enrichTrip(localTrip), mode: 'local' };
  }
}

export async function saveUpdatedTravelTrip(
  tripId: string,
  input: UpdateTravelTripInput,
): Promise<{ trip: TravelTripWithAnalyticsDto; mode: TravelSyncMode }> {
  try {
    const updated = await apiClient.updateTravelTrip(tripId, input);
    const next = readLocalTrips().map((t) => (t.id === tripId ? updated : t));
    writeLocalTrips(next);
    return { trip: updated, mode: 'cloud' };
  } catch {
    const existingList = readLocalTrips();
    const target = existingList.find((t) => t.id === tripId);
    if (!target) throw new Error('Perjalanan tidak ditemukan');
    const patched: TravelTripRecord = {
      ...target,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.destination !== undefined ? { destination: input.destination } : {}),
      ...(input.countries !== undefined ? { countries: input.countries } : {}),
      ...(input.startDate !== undefined
        ? { startDate: input.startDate.toISOString().slice(0, 10) }
        : {}),
      ...(input.endDate !== undefined
        ? { endDate: input.endDate.toISOString().slice(0, 10) }
        : {}),
      ...(input.homeCurrency !== undefined ? { homeCurrency: input.homeCurrency } : {}),
      ...(input.defaultLocalCurrency !== undefined
        ? { defaultLocalCurrency: input.defaultLocalCurrency }
        : {}),
      ...(input.totalBudget !== undefined
        ? { totalBudget: toFixedMoneyString(input.totalBudget) }
        : {}),
      ...(input.dailyBudget !== undefined
        ? { dailyBudget: input.dailyBudget ? toFixedMoneyString(input.dailyBudget) : null }
        : {}),
      ...(input.cashPocketInitial !== undefined
        ? { cashPocketInitial: toFixedMoneyString(input.cashPocketInitial) }
        : {}),
      ...(input.cashPocketCurrency !== undefined
        ? { cashPocketCurrency: input.cashPocketCurrency }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.participants !== undefined ? { participants: input.participants } : {}),
      ...(input.coverEmoji !== undefined ? { coverEmoji: input.coverEmoji } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    };
    writeLocalTrips(existingList.map((t) => (t.id === tripId ? patched : t)));
    return { trip: enrichTrip(patched), mode: 'local' };
  }
}

export async function removeTravelTrip(tripId: string): Promise<TravelSyncMode> {
  try {
    await apiClient.deleteTravelTrip(tripId);
    writeLocalTrips(readLocalTrips().filter((t) => t.id !== tripId));
    return 'cloud';
  } catch {
    writeLocalTrips(readLocalTrips().filter((t) => t.id !== tripId));
    return 'local';
  }
}

export async function saveNewTravelExpense(
  tripId: string,
  input: CreateTravelExpenseInput,
): Promise<{ expense: TravelExpenseRecord; mode: TravelSyncMode }> {
  try {
    const created = await apiClient.addTravelExpense(tripId, input);
    const next = readLocalTrips().map((t) => {
      if (t.id !== tripId) return t;
      return {
        ...t,
        expenses: [created, ...t.expenses],
        itinerary: input.itineraryItemId
          ? t.itinerary.map((it) =>
              it.id === input.itineraryItemId ? { ...it, isRealized: true } : it,
            )
          : t.itinerary,
      };
    });
    writeLocalTrips(next);
    return { expense: created, mode: 'cloud' };
  } catch {
    const homeAmount = convertToHomeAmount(input.amount, input.exchangeRate);
    const localExp: TravelExpenseRecord = {
      id: generateLocalId(),
      title: input.title,
      category: input.category,
      amount: toFixedMoneyString(input.amount),
      currency: input.currency,
      exchangeRate: input.exchangeRate,
      homeAmount,
      isCustomRate: input.isCustomRate,
      date: input.date.toISOString().slice(0, 10),
      spreadDays: input.spreadDays,
      paymentMethod: input.paymentMethod,
      country: input.country ?? null,
      location: input.location ?? null,
      note: input.note ?? null,
      receiptSummary: input.receiptSummary ?? null,
      paidByParticipantId: input.paidByParticipantId,
      splitType: input.splitType,
      splits: input.splits,
      itineraryItemId: input.itineraryItemId ?? null,
      linkedTransactionId: null,
    };
    const next = readLocalTrips().map((t) => {
      if (t.id !== tripId) return t;
      return {
        ...t,
        expenses: [localExp, ...t.expenses],
        itinerary: input.itineraryItemId
          ? t.itinerary.map((it) =>
              it.id === input.itineraryItemId ? { ...it, isRealized: true } : it,
            )
          : t.itinerary,
      };
    });
    writeLocalTrips(next);
    return { expense: localExp, mode: 'local' };
  }
}

export async function saveUpdatedTravelExpense(
  tripId: string,
  expenseId: string,
  input: UpdateTravelExpenseInput,
): Promise<{ expense: TravelExpenseRecord; mode: TravelSyncMode }> {
  try {
    const updated = await apiClient.updateTravelExpense(tripId, expenseId, input);
    const next = readLocalTrips().map((t) =>
      t.id !== tripId
        ? t
        : { ...t, expenses: t.expenses.map((e) => (e.id === expenseId ? updated : e)) },
    );
    writeLocalTrips(next);
    return { expense: updated, mode: 'cloud' };
  } catch {
    let updatedExpense: TravelExpenseRecord | null = null;
    const next = readLocalTrips().map((t) => {
      if (t.id !== tripId) return t;
      return {
        ...t,
        expenses: t.expenses.map((e) => {
          if (e.id !== expenseId) return e;
          const nextAmount =
            input.amount !== undefined ? toFixedMoneyString(input.amount) : e.amount;
          const nextRate =
            input.exchangeRate !== undefined ? input.exchangeRate : e.exchangeRate;
          updatedExpense = {
            ...e,
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.category !== undefined ? { category: input.category } : {}),
            amount: nextAmount,
            ...(input.currency !== undefined ? { currency: input.currency } : {}),
            exchangeRate: nextRate,
            homeAmount: convertToHomeAmount(nextAmount, nextRate),
            ...(input.isCustomRate !== undefined ? { isCustomRate: input.isCustomRate } : {}),
            ...(input.date !== undefined
              ? { date: input.date.toISOString().slice(0, 10) }
              : {}),
            ...(input.spreadDays !== undefined ? { spreadDays: input.spreadDays } : {}),
            ...(input.paymentMethod !== undefined ? { paymentMethod: input.paymentMethod } : {}),
            ...(input.country !== undefined ? { country: input.country } : {}),
            ...(input.location !== undefined ? { location: input.location } : {}),
            ...(input.note !== undefined ? { note: input.note } : {}),
            ...(input.receiptSummary !== undefined
              ? { receiptSummary: input.receiptSummary }
              : {}),
            ...(input.paidByParticipantId !== undefined
              ? { paidByParticipantId: input.paidByParticipantId }
              : {}),
            ...(input.splitType !== undefined ? { splitType: input.splitType } : {}),
            ...(input.splits !== undefined ? { splits: input.splits } : {}),
            ...(input.itineraryItemId !== undefined
              ? { itineraryItemId: input.itineraryItemId }
              : {}),
          };
          return updatedExpense;
        }),
      };
    });
    if (!updatedExpense) throw new Error('Pengeluaran tidak ditemukan');
    writeLocalTrips(next);
    return { expense: updatedExpense, mode: 'local' };
  }
}

export async function removeTravelExpense(
  tripId: string,
  expenseId: string,
): Promise<TravelSyncMode> {
  try {
    await apiClient.deleteTravelExpense(tripId, expenseId);
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, expenses: t.expenses.filter((e) => e.id !== expenseId) },
      ),
    );
    return 'cloud';
  } catch {
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, expenses: t.expenses.filter((e) => e.id !== expenseId) },
      ),
    );
    return 'local';
  }
}

export async function saveNewItineraryItem(
  tripId: string,
  input: CreateTravelItineraryItemInput,
): Promise<{ item: TravelItineraryRecord; mode: TravelSyncMode }> {
  try {
    const created = await apiClient.addTravelItineraryItem(tripId, input);
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, itinerary: [...t.itinerary, created] },
      ),
    );
    return { item: created, mode: 'cloud' };
  } catch {
    const localItem: TravelItineraryRecord = {
      id: generateLocalId(),
      dayNumber: input.dayNumber,
      date: input.date ? input.date.toISOString().slice(0, 10) : null,
      title: input.title,
      category: input.category,
      location: input.location ?? null,
      plannedAmount: toFixedMoneyString(input.plannedAmount),
      currency: input.currency,
      exchangeRate: input.exchangeRate,
      plannedHomeAmount: convertToHomeAmount(input.plannedAmount, input.exchangeRate),
      note: input.note ?? null,
      isRealized: input.isRealized,
    };
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, itinerary: [...t.itinerary, localItem] },
      ),
    );
    return { item: localItem, mode: 'local' };
  }
}

export async function toggleItineraryItemRealized(
  tripId: string,
  itemId: string,
  isRealized: boolean,
): Promise<TravelSyncMode> {
  const payload: UpdateTravelItineraryItemInput = { isRealized };
  try {
    await apiClient.updateTravelItineraryItem(tripId, itemId, payload);
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId
          ? t
          : {
              ...t,
              itinerary: t.itinerary.map((i) => (i.id === itemId ? { ...i, isRealized } : i)),
            },
      ),
    );
    return 'cloud';
  } catch {
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId
          ? t
          : {
              ...t,
              itinerary: t.itinerary.map((i) => (i.id === itemId ? { ...i, isRealized } : i)),
            },
      ),
    );
    return 'local';
  }
}

export async function removeItineraryItem(
  tripId: string,
  itemId: string,
): Promise<TravelSyncMode> {
  try {
    await apiClient.deleteTravelItineraryItem(tripId, itemId);
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, itinerary: t.itinerary.filter((i) => i.id !== itemId) },
      ),
    );
    return 'cloud';
  } catch {
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, itinerary: t.itinerary.filter((i) => i.id !== itemId) },
      ),
    );
    return 'local';
  }
}

export async function saveNewSettlement(
  tripId: string,
  input: CreateTravelSettlementInput,
): Promise<{ settlement: TravelSettlementRecord; mode: TravelSyncMode }> {
  try {
    const created = await apiClient.addTravelSettlement(tripId, input);
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, settlements: [created, ...t.settlements] },
      ),
    );
    return { settlement: created, mode: 'cloud' };
  } catch {
    const localSt: TravelSettlementRecord = {
      id: generateLocalId(),
      fromParticipantId: input.fromParticipantId,
      toParticipantId: input.toParticipantId,
      amount: toFixedMoneyString(input.amount),
      date: input.date.toISOString().slice(0, 10),
      note: input.note ?? null,
    };
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId ? t : { ...t, settlements: [localSt, ...t.settlements] },
      ),
    );
    return { settlement: localSt, mode: 'local' };
  }
}

export async function removeSettlement(
  tripId: string,
  settlementId: string,
): Promise<TravelSyncMode> {
  try {
    await apiClient.deleteTravelSettlement(tripId, settlementId);
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId
          ? t
          : { ...t, settlements: t.settlements.filter((s) => s.id !== settlementId) },
      ),
    );
    return 'cloud';
  } catch {
    writeLocalTrips(
      readLocalTrips().map((t) =>
        t.id !== tripId
          ? t
          : { ...t, settlements: t.settlements.filter((s) => s.id !== settlementId) },
      ),
    );
    return 'local';
  }
}

export function downloadTripCsvClient(trip: TravelTripRecord): void {
  const csv = `\uFEFF${buildTravelTripCsv(trip)}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeName =
    trip.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'travel-budget';
  const a = document.createElement('a');
  a.href = url;
  a.download = `fintrack-travel-${safeName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Membuat template perjalanan contoh (Tokyo & Kyoto 5 Hari) lengkap dengan semua fitur
 * dari 5 referensi (multi-day spread, itinerary planned vs actual, subgroup split, cash pocket).
 */
export async function createDemoJapanTrip(): Promise<{
  trip: TravelTripWithAnalyticsDto;
  mode: TravelSyncMode;
}> {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - 1);
  const end = new Date(start);
  end.setDate(start.getDate() + 4); // 5 hari

  const dayIso = (offset: number) => {
    const d = new Date(start);
    d.setDate(start.getDate() + offset);
    return d;
  };

  const created = await saveNewTravelTrip({
    name: 'Liburan Tokyo & Kyoto',
    destination: 'Tokyo & Kyoto, Jepang',
    countries: ['Jepang'],
    startDate: start,
    endDate: end,
    homeCurrency: 'IDR',
    defaultLocalCurrency: 'JPY',
    totalBudget: '18000000',
    cashPocketInitial: '80000',
    cashPocketCurrency: 'JPY',
    status: 'ACTIVE',
    participants: [
      { id: 'self', name: 'Saya', isSelf: true },
      { id: 'budi', name: 'Budi' },
      { id: 'sinta', name: 'Sinta' },
    ],
    coverEmoji: '🇯🇵',
    color: '#2528D0',
    note: 'Contoh trip lengkap: multi-day spread hotel, kantong tunai JPY, itinerary planned vs actual, dan split grup.',
  });

  const tripId = created.trip.id;

  const it1 = await saveNewItineraryItem(tripId, {
    dayNumber: 1,
    date: dayIso(0),
    title: 'Hotel Shinjuku Granbell (4 Malam)',
    category: 'ACCOMMODATION',
    location: 'Shinjuku, Tokyo',
    plannedAmount: '64000',
    currency: 'JPY',
    exchangeRate: '105',
    note: 'Estimasi dibagi 3 orang, sebar 4 hari',
    isRealized: false,
  });

  await saveNewItineraryItem(tripId, {
    dayNumber: 2,
    date: dayIso(1),
    title: 'Tiket teamLab Planets & Kuliner Tsukiji',
    category: 'ACTIVITIES',
    location: 'Toyosu, Tokyo',
    plannedAmount: '12000',
    currency: 'JPY',
    exchangeRate: '105',
    note: 'Pesan tiket online H-1',
    isRealized: false,
  });

  await saveNewItineraryItem(tripId, {
    dayNumber: 3,
    date: dayIso(2),
    title: 'Shinkansen Tokyo → Kyoto',
    category: 'TRANSPORT',
    location: 'Tokyo Station',
    plannedAmount: '14000',
    currency: 'JPY',
    exchangeRate: '105',
    note: 'Nozomi reserved seat',
    isRealized: false,
  });

  await saveNewTravelExpense(tripId, {
    title: 'Hotel Shinjuku Granbell (4 Malam)',
    category: 'ACCOMMODATION',
    amount: '60000',
    currency: 'JPY',
    exchangeRate: '105',
    isCustomRate: true,
    date: dayIso(0),
    spreadDays: 4,
    paymentMethod: 'CARD',
    country: 'Jepang',
    location: 'Shinjuku, Tokyo',
    note: 'Kurs dikunci sesuai tagihan kartu kredit BCA. Disebar rata 4 hari.',
    paidByParticipantId: 'self',
    splitType: 'EQUAL',
    splits: [{ participantId: 'self' }, { participantId: 'budi' }, { participantId: 'sinta' }],
    itineraryItemId: it1.item.id,
    syncToMainWallet: false,
  });

  await saveNewTravelExpense(tripId, {
    title: 'Ramen Ichiran Shibuya (Subgroup)',
    category: 'FOOD',
    amount: '5400',
    currency: 'JPY',
    exchangeRate: '105',
    isCustomRate: false,
    date: dayIso(0),
    spreadDays: 1,
    paymentMethod: 'CASH',
    country: 'Jepang',
    location: 'Shibuya, Tokyo',
    note: 'Hanya Saya & Budi (Sinta belanja di Harajuku)',
    paidByParticipantId: 'budi',
    splitType: 'EQUAL',
    splits: [{ participantId: 'self' }, { participantId: 'budi' }],
    syncToMainWallet: false,
  });

  await saveNewTravelExpense(tripId, {
    title: 'Top-up Suica & Tiket Skyliner',
    category: 'TRANSPORT',
    amount: '9500',
    currency: 'JPY',
    exchangeRate: '105',
    isCustomRate: false,
    date: dayIso(1),
    spreadDays: 1,
    paymentMethod: 'CASH',
    country: 'Jepang',
    location: 'Narita / Ueno',
    note: 'Bayar tunai dari kantong uang tukar JPY',
    paidByParticipantId: 'sinta',
    splitType: 'PERCENTAGE',
    splits: [
      { participantId: 'self', percentage: 40 },
      { participantId: 'budi', percentage: 30 },
      { participantId: 'sinta', percentage: 30 },
    ],
    syncToMainWallet: false,
  });

  const reloaded = await loadTravelTrips();
  const found = reloaded.trips.find((t) => t.id === tripId) ?? created.trip;
  return { trip: found, mode: reloaded.mode };
}
