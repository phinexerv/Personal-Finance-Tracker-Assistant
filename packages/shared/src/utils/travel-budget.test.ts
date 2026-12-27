import { describe, expect, it } from 'vitest';
import {
  buildTravelTripCsv,
  computeTravelTripAnalytics,
  convertToHomeAmount,
  resolveExpenseShares,
  type TravelTripRecord,
} from './travel-budget';

function makeSampleTrip(): TravelTripRecord {
  return {
    id: 'trip-1',
    name: 'Liburan Tokyo & Osaka',
    destination: 'Jepang',
    countries: ['Jepang'],
    startDate: '2026-05-01',
    endDate: '2026-05-04', // 4 hari
    homeCurrency: 'IDR',
    defaultLocalCurrency: 'JPY',
    totalBudget: '12000000.00',
    dailyBudget: null,
    cashPocketInitial: '50000.00',
    cashPocketCurrency: 'JPY',
    status: 'ACTIVE',
    participants: [
      { id: 'self', name: 'Saya', isSelf: true },
      { id: 'budi', name: 'Budi' },
      { id: 'sinta', name: 'Sinta' },
    ],
    coverEmoji: '🇯🇵',
    color: '#2528D0',
    note: null,
    expenses: [
      {
        id: 'e-1',
        title: 'Hotel Shinjuku (4 Malam)',
        category: 'ACCOMMODATION',
        amount: '40000.00',
        currency: 'JPY',
        exchangeRate: '100',
        homeAmount: '4000000.00',
        isCustomRate: true,
        date: '2026-05-01',
        spreadDays: 4, // Rp 1.000.000 per hari
        paymentMethod: 'CARD',
        country: 'Jepang',
        location: 'Shinjuku',
        note: 'Booking lunas',
        paidByParticipantId: 'self',
        splitType: 'EQUAL',
        splits: [
          { participantId: 'self' },
          { participantId: 'budi' },
          { participantId: 'sinta' },
        ],
        itineraryItemId: 'it-1',
      },
      {
        id: 'e-2',
        title: 'Ramen Ichiran (Subgroup Saya & Budi)',
        category: 'FOOD',
        amount: '4000.00',
        currency: 'JPY',
        exchangeRate: '100',
        homeAmount: '400000.00',
        isCustomRate: false,
        date: '2026-05-01',
        spreadDays: 1,
        paymentMethod: 'CASH',
        country: 'Jepang',
        location: 'Shibuya',
        note: null,
        paidByParticipantId: 'budi',
        splitType: 'EQUAL',
        splits: [{ participantId: 'self' }, { participantId: 'budi' }], // Subgroup: Sinta tidak ikut
        itineraryItemId: null,
      },
      {
        id: 'e-3',
        title: 'Suica & Tiket Kereta (Persentase)',
        category: 'TRANSPORT',
        amount: '10000.00',
        currency: 'JPY',
        exchangeRate: '100',
        homeAmount: '1000000.00',
        isCustomRate: false,
        date: '2026-05-02',
        spreadDays: 1,
        paymentMethod: 'CASH',
        country: 'Jepang',
        location: 'Tokyo Station',
        note: null,
        paidByParticipantId: 'sinta',
        splitType: 'PERCENTAGE',
        splits: [
          { participantId: 'self', percentage: 50 },
          { participantId: 'budi', percentage: 25 },
          { participantId: 'sinta', percentage: 25 },
        ],
        itineraryItemId: null,
      },
    ],
    itinerary: [
      {
        id: 'it-1',
        dayNumber: 1,
        date: '2026-05-01',
        title: 'Check-in Hotel Shinjuku',
        category: 'ACCOMMODATION',
        location: 'Shinjuku',
        plannedAmount: '45000.00',
        currency: 'JPY',
        exchangeRate: '100',
        plannedHomeAmount: '4500000.00',
        note: null,
        isRealized: true,
      },
    ],
    settlements: [],
  };
}

describe('travel-budget analytics engine', () => {
  it('converts foreign currency amount accurately using exchange rate', () => {
    expect(convertToHomeAmount('15000', '105.5')).toBe('1582500.00');
  });

  it('computes dynamic daily budget and multi-day expense spreading (TravelSpend)', () => {
    const trip = makeSampleTrip();
    const analytics = computeTravelTripAnalytics(trip, new Date('2026-05-02T12:00:00Z'));

    expect(analytics.totalDays).toBe(4);
    expect(analytics.elapsedDays).toBe(2);
    expect(analytics.remainingDays).toBe(3); // Hari 2, 3, 4
    expect(analytics.totalSpent).toBe(5400000);
    expect(analytics.remainingBudget).toBe(6600000);
    expect(analytics.dynamicDailyBudget).toBe(2200000); // 6.6jt / 3 hari tersisa

    // Multi-day spread: Hotel 4jt dibagi 4 hari = 1jt/hari
    // Hari 1: 1jt (hotel) + 400rb (ramen) = 1.4jt
    // Hari 2: 1jt (hotel) + 1jt (kereta) = 2.0jt
    // Hari 3 & 4: 1jt (hotel) masing-masing
    expect(analytics.dailySeries[0].spreadAmount).toBe(1400000);
    expect(analytics.dailySeries[1].spreadAmount).toBe(2000000);
    expect(analytics.dailySeries[2].spreadAmount).toBe(1000000);
    expect(analytics.dailySeries[3].spreadAmount).toBe(1000000);
  });

  it('tracks Cash Pocket balance separately from Card (Trabee Pocket)', () => {
    const trip = makeSampleTrip();
    const analytics = computeTravelTripAnalytics(trip, new Date('2026-05-02T12:00:00Z'));

    const cashPocket = analytics.paymentPockets.find((p) => p.method === 'CASH');
    const cardPocket = analytics.paymentPockets.find((p) => p.method === 'CARD');

    expect(cashPocket?.spentHome).toBe(1400000);
    expect(cashPocket?.cashPocket?.initialLocal).toBe(50000);
    expect(cashPocket?.cashPocket?.spentLocal).toBe(14000); // 4000 + 10000 JPY
    expect(cashPocket?.cashPocket?.remainingLocal).toBe(36000);
    expect(cardPocket?.spentHome).toBe(4000000);
  });

  it('compares itinerary planned vs actual budget (Wanderlog)', () => {
    const trip = makeSampleTrip();
    const analytics = computeTravelTripAnalytics(trip, new Date('2026-05-02T12:00:00Z'));

    expect(analytics.totalPlannedItinerary).toBe(4500000);
    expect(analytics.itineraryByDay[0].plannedHome).toBe(4500000);
    expect(analytics.itineraryByDay[0].actualHome).toBe(4400000); // 4jt hotel + 400rb ramen di hari 1
    expect(analytics.itineraryByDay[0].items[0].actualLinkedHome).toBe(4000000);
  });

  it('computes subgroup splits, debt simplification, and settlements (Tricount + Splitwise)', () => {
    const trip = makeSampleTrip();
    const analytics = computeTravelTripAnalytics(trip, new Date('2026-05-02T12:00:00Z'));

    // Net balances sum must equal 0
    const sumNet = analytics.participantBalances.reduce((acc, b) => acc + b.netBalance, 0);
    expect(Math.abs(sumNet)).toBeLessThan(0.05);

    // Simplified transfers must completely balance all debts
    expect(analytics.simplifiedTransfers.length).toBeGreaterThan(0);
    expect(analytics.simplifiedTransfers.length).toBeLessThanOrEqual(2);

    // Apply all simplified transfers as settlements -> everyone becomes settled!
    trip.settlements = analytics.simplifiedTransfers.map((t, idx) => ({
      id: `st-${idx}`,
      fromParticipantId: t.fromParticipantId,
      toParticipantId: t.toParticipantId,
      amount: String(t.amount),
      date: '2026-05-04',
      note: 'Lunas',
    }));

    const afterSettlement = computeTravelTripAnalytics(trip, new Date('2026-05-04T12:00:00Z'));
    expect(afterSettlement.simplifiedTransfers).toHaveLength(0);
  });

  it('supports SHARES and EXACT split calculations', () => {
    const participants = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ];
    const shares = resolveExpenseShares(
      {
        homeAmount: '300000.00',
        paidByParticipantId: 'a',
        splitType: 'SHARES',
        splits: [
          { participantId: 'a', shares: 2 },
          { participantId: 'b', shares: 1 },
        ],
      },
      participants,
    );
    expect(shares.a).toBe(200000);
    expect(shares.b).toBe(100000);
  });

  it('builds CSV export with headers and rows', () => {
    const csv = buildTravelTripCsv(makeSampleTrip());
    const lines = csv.split('\r\n');
    expect(lines.length).toBe(4); // header + 3 expenses
    expect(lines[0]).toContain('Nominal (IDR)');
    expect(lines[1]).toContain('Hotel Shinjuku');
  });
});
