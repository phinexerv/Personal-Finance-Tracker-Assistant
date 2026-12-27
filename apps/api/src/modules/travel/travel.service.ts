import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import {
  buildTravelTripCsv,
  computeTravelTripAnalytics,
  convertToHomeAmount,
  toFixedMoneyString,
  type CreateTravelExpenseInput,
  type CreateTravelItineraryItemInput,
  type CreateTravelSettlementInput,
  type CreateTravelTripInput,
  type TravelExpenseCategory,
  type TravelExpenseRecord,
  type TravelExpenseSplitItem,
  type TravelItineraryRecord,
  type TravelParticipant,
  type TravelPaymentMethod,
  type TravelSettlementRecord,
  type TravelSplitType,
  type TravelTripRecord,
  type TravelTripStatus,
  type UpdateTravelExpenseInput,
  type UpdateTravelItineraryItemInput,
  type UpdateTravelTripInput,
} from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';

@Injectable()
export class TravelService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly transactionsService?: TransactionsService,
  ) {}

  async findAllTrips(userId: string) {
    const trips = await this.prisma.travelTrip.findMany({
      where: { userId, deletedAt: null },
      include: {
        expenses: { orderBy: { date: 'desc' } },
        itinerary: { orderBy: [{ dayNumber: 'asc' }, { createdAt: 'asc' }] },
        settlements: { orderBy: { date: 'desc' } },
      },
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
    });

    return trips.map((t) => {
      const record = this.serializeTrip(t);
      const analytics = computeTravelTripAnalytics(record);
      return {
        ...record,
        analytics,
      };
    });
  }

  async findOneTrip(userId: string, tripId: string) {
    const trip = await this.prisma.travelTrip.findFirst({
      where: { id: tripId, userId, deletedAt: null },
      include: {
        expenses: { orderBy: { date: 'desc' } },
        itinerary: { orderBy: [{ dayNumber: 'asc' }, { createdAt: 'asc' }] },
        settlements: { orderBy: { date: 'desc' } },
      },
    });
    if (!trip) {
      throw new NotFoundException({
        code: 'TRAVEL_TRIP_NOT_FOUND',
        message: 'Perjalanan tidak ditemukan',
      });
    }
    const record = this.serializeTrip(trip);
    return {
      ...record,
      analytics: computeTravelTripAnalytics(record),
    };
  }

  async createTrip(userId: string, input: CreateTravelTripInput) {
    const created = await this.prisma.travelTrip.create({
      data: {
        userId,
        name: input.name,
        destination: input.destination,
        countries: input.countries as unknown as Prisma.InputJsonValue,
        startDate: input.startDate,
        endDate: input.endDate,
        homeCurrency: input.homeCurrency,
        defaultLocalCurrency: input.defaultLocalCurrency,
        totalBudget: toFixedMoneyString(input.totalBudget),
        dailyBudget: input.dailyBudget ? toFixedMoneyString(input.dailyBudget) : null,
        cashPocketInitial: toFixedMoneyString(input.cashPocketInitial),
        cashPocketCurrency: input.cashPocketCurrency,
        status: input.status,
        participants: input.participants as unknown as Prisma.InputJsonValue,
        coverEmoji: input.coverEmoji,
        color: input.color,
        note: input.note ?? null,
      },
      include: {
        expenses: true,
        itinerary: true,
        settlements: true,
      },
    });

    const record = this.serializeTrip(created);
    return {
      ...record,
      analytics: computeTravelTripAnalytics(record),
    };
  }

  async updateTrip(userId: string, tripId: string, input: UpdateTravelTripInput) {
    const existing = await this.prisma.travelTrip.findFirst({
      where: { id: tripId, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRAVEL_TRIP_NOT_FOUND',
        message: 'Perjalanan tidak ditemukan',
      });
    }

    const nextStart = input.startDate ?? existing.startDate;
    const nextEnd = input.endDate ?? existing.endDate;
    if (nextEnd < nextStart) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Tanggal selesai harus sama atau setelah tanggal mulai',
      });
    }

    const updated = await this.prisma.travelTrip.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.destination !== undefined ? { destination: input.destination } : {}),
        ...(input.countries !== undefined
          ? { countries: input.countries as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
        ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
        ...(input.homeCurrency !== undefined ? { homeCurrency: input.homeCurrency } : {}),
        ...(input.defaultLocalCurrency !== undefined
          ? { defaultLocalCurrency: input.defaultLocalCurrency }
          : {}),
        ...(input.totalBudget !== undefined
          ? { totalBudget: toFixedMoneyString(input.totalBudget) }
          : {}),
        ...(input.dailyBudget !== undefined
          ? {
              dailyBudget:
                input.dailyBudget === null ? null : toFixedMoneyString(input.dailyBudget),
            }
          : {}),
        ...(input.cashPocketInitial !== undefined
          ? { cashPocketInitial: toFixedMoneyString(input.cashPocketInitial) }
          : {}),
        ...(input.cashPocketCurrency !== undefined
          ? { cashPocketCurrency: input.cashPocketCurrency }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.participants !== undefined
          ? { participants: input.participants as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.coverEmoji !== undefined ? { coverEmoji: input.coverEmoji } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
      include: {
        expenses: { orderBy: { date: 'desc' } },
        itinerary: { orderBy: [{ dayNumber: 'asc' }, { createdAt: 'asc' }] },
        settlements: { orderBy: { date: 'desc' } },
      },
    });

    const record = this.serializeTrip(updated);
    return {
      ...record,
      analytics: computeTravelTripAnalytics(record),
    };
  }

  async deleteTrip(userId: string, tripId: string) {
    const existing = await this.prisma.travelTrip.findFirst({
      where: { id: tripId, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRAVEL_TRIP_NOT_FOUND',
        message: 'Perjalanan tidak ditemukan',
      });
    }
    await this.prisma.travelTrip.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id: existing.id };
  }

  async addExpense(userId: string, tripId: string, input: CreateTravelExpenseInput) {
    const trip = await this.prisma.travelTrip.findFirst({
      where: { id: tripId, userId, deletedAt: null },
    });
    if (!trip) {
      throw new NotFoundException({
        code: 'TRAVEL_TRIP_NOT_FOUND',
        message: 'Perjalanan tidak ditemukan',
      });
    }

    const homeAmount = convertToHomeAmount(input.amount, input.exchangeRate);
    let linkedTransactionId: string | null = null;

    if (
      input.syncToMainWallet &&
      input.mainAccountId &&
      input.mainCategoryId &&
      this.transactionsService
    ) {
      const createdTx = await this.transactionsService.create(userId, {
        accountId: input.mainAccountId,
        categoryId: input.mainCategoryId,
        type: 'EXPENSE',
        amount: homeAmount,
        currency: trip.homeCurrency,
        exchangeRate: '1',
        date: input.date,
        merchant: input.title,
        note: `[Travel: ${trip.name}] ${input.note ?? ''}`.trim(),
      });
      linkedTransactionId = createdTx.id;
    }

    const created = await this.prisma.travelExpense.create({
      data: {
        userId,
        tripId: trip.id,
        itineraryItemId: input.itineraryItemId ?? null,
        linkedTransactionId,
        title: input.title,
        category: input.category,
        amount: toFixedMoneyString(input.amount),
        currency: input.currency,
        exchangeRate: input.exchangeRate,
        homeAmount,
        isCustomRate: input.isCustomRate,
        date: input.date,
        spreadDays: input.spreadDays,
        paymentMethod: input.paymentMethod,
        country: input.country ?? null,
        location: input.location ?? null,
        note: input.note ?? null,
        receiptSummary: input.receiptSummary ?? null,
        paidByParticipantId: input.paidByParticipantId,
        splitType: input.splitType,
        splits: input.splits as unknown as Prisma.InputJsonValue,
      },
    });

    if (input.itineraryItemId) {
      await this.prisma.travelItineraryItem
        .updateMany({
          where: { id: input.itineraryItemId, tripId: trip.id, userId },
          data: { isRealized: true },
        })
        .catch(() => undefined);
    }

    return this.serializeExpense(created);
  }

  async updateExpense(
    userId: string,
    tripId: string,
    expenseId: string,
    input: UpdateTravelExpenseInput,
  ) {
    const existing = await this.prisma.travelExpense.findFirst({
      where: { id: expenseId, tripId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRAVEL_EXPENSE_NOT_FOUND',
        message: 'Pengeluaran travel tidak ditemukan',
      });
    }

    const nextAmount = input.amount !== undefined ? toFixedMoneyString(input.amount) : existing.amount.toString();
    const nextRate = input.exchangeRate !== undefined ? input.exchangeRate : existing.exchangeRate.toString();
    const nextHomeAmount = convertToHomeAmount(nextAmount, nextRate);

    const updated = await this.prisma.travelExpense.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.amount !== undefined ? { amount: nextAmount } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.exchangeRate !== undefined ? { exchangeRate: nextRate } : {}),
        homeAmount: nextHomeAmount,
        ...(input.isCustomRate !== undefined ? { isCustomRate: input.isCustomRate } : {}),
        ...(input.date !== undefined ? { date: input.date } : {}),
        ...(input.spreadDays !== undefined ? { spreadDays: input.spreadDays } : {}),
        ...(input.paymentMethod !== undefined ? { paymentMethod: input.paymentMethod } : {}),
        ...(input.country !== undefined ? { country: input.country } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.receiptSummary !== undefined ? { receiptSummary: input.receiptSummary } : {}),
        ...(input.paidByParticipantId !== undefined
          ? { paidByParticipantId: input.paidByParticipantId }
          : {}),
        ...(input.splitType !== undefined ? { splitType: input.splitType } : {}),
        ...(input.splits !== undefined
          ? { splits: input.splits as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.itineraryItemId !== undefined ? { itineraryItemId: input.itineraryItemId } : {}),
      },
    });

    return this.serializeExpense(updated);
  }

  async deleteExpense(userId: string, tripId: string, expenseId: string) {
    const existing = await this.prisma.travelExpense.findFirst({
      where: { id: expenseId, tripId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRAVEL_EXPENSE_NOT_FOUND',
        message: 'Pengeluaran travel tidak ditemukan',
      });
    }
    await this.prisma.travelExpense.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id };
  }

  async addItineraryItem(
    userId: string,
    tripId: string,
    input: CreateTravelItineraryItemInput,
  ) {
    const trip = await this.prisma.travelTrip.findFirst({
      where: { id: tripId, userId, deletedAt: null },
    });
    if (!trip) {
      throw new NotFoundException({
        code: 'TRAVEL_TRIP_NOT_FOUND',
        message: 'Perjalanan tidak ditemukan',
      });
    }

    const plannedHomeAmount = convertToHomeAmount(input.plannedAmount, input.exchangeRate);
    const created = await this.prisma.travelItineraryItem.create({
      data: {
        userId,
        tripId: trip.id,
        dayNumber: input.dayNumber,
        date: input.date ?? null,
        title: input.title,
        category: input.category,
        location: input.location ?? null,
        plannedAmount: toFixedMoneyString(input.plannedAmount),
        currency: input.currency,
        exchangeRate: input.exchangeRate,
        plannedHomeAmount,
        note: input.note ?? null,
        isRealized: input.isRealized,
      },
    });
    return this.serializeItinerary(created);
  }

  async updateItineraryItem(
    userId: string,
    tripId: string,
    itemId: string,
    input: UpdateTravelItineraryItemInput,
  ) {
    const existing = await this.prisma.travelItineraryItem.findFirst({
      where: { id: itemId, tripId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRAVEL_ITINERARY_NOT_FOUND',
        message: 'Item itinerary tidak ditemukan',
      });
    }

    const nextAmount =
      input.plannedAmount !== undefined
        ? toFixedMoneyString(input.plannedAmount)
        : existing.plannedAmount.toString();
    const nextRate =
      input.exchangeRate !== undefined ? input.exchangeRate : existing.exchangeRate.toString();
    const nextHome = convertToHomeAmount(nextAmount, nextRate);

    const updated = await this.prisma.travelItineraryItem.update({
      where: { id: existing.id },
      data: {
        ...(input.dayNumber !== undefined ? { dayNumber: input.dayNumber } : {}),
        ...(input.date !== undefined ? { date: input.date } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.plannedAmount !== undefined ? { plannedAmount: nextAmount } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.exchangeRate !== undefined ? { exchangeRate: nextRate } : {}),
        plannedHomeAmount: nextHome,
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.isRealized !== undefined ? { isRealized: input.isRealized } : {}),
      },
    });
    return this.serializeItinerary(updated);
  }

  async deleteItineraryItem(userId: string, tripId: string, itemId: string) {
    const existing = await this.prisma.travelItineraryItem.findFirst({
      where: { id: itemId, tripId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRAVEL_ITINERARY_NOT_FOUND',
        message: 'Item itinerary tidak ditemukan',
      });
    }
    await this.prisma.travelItineraryItem.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id };
  }

  async addSettlement(userId: string, tripId: string, input: CreateTravelSettlementInput) {
    const trip = await this.prisma.travelTrip.findFirst({
      where: { id: tripId, userId, deletedAt: null },
    });
    if (!trip) {
      throw new NotFoundException({
        code: 'TRAVEL_TRIP_NOT_FOUND',
        message: 'Perjalanan tidak ditemukan',
      });
    }
    const created = await this.prisma.travelSettlement.create({
      data: {
        userId,
        tripId: trip.id,
        fromParticipantId: input.fromParticipantId,
        toParticipantId: input.toParticipantId,
        amount: toFixedMoneyString(input.amount),
        date: input.date,
        note: input.note ?? null,
      },
    });
    return this.serializeSettlement(created);
  }

  async deleteSettlement(userId: string, tripId: string, settlementId: string) {
    const existing = await this.prisma.travelSettlement.findFirst({
      where: { id: settlementId, tripId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRAVEL_SETTLEMENT_NOT_FOUND',
        message: 'Catatan pelunasan tidak ditemukan',
      });
    }
    await this.prisma.travelSettlement.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id };
  }

  async exportTripCsv(userId: string, tripId: string): Promise<{ fileName: string; csv: string }> {
    const detail = await this.findOneTrip(userId, tripId);
    const safeName = detail.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'travel-budget';
    return {
      fileName: `fintrack-travel-${safeName}.csv`,
      csv: buildTravelTripCsv(detail),
    };
  }

  private serializeTrip(trip: {
    id: string;
    name: string;
    destination: string;
    countries: Prisma.JsonValue;
    startDate: Date;
    endDate: Date;
    homeCurrency: string;
    defaultLocalCurrency: string;
    totalBudget: { toString(): string };
    dailyBudget: { toString(): string } | null;
    cashPocketInitial: { toString(): string };
    cashPocketCurrency: string;
    status: string;
    participants: Prisma.JsonValue;
    coverEmoji: string;
    color: string;
    note: string | null;
    expenses?: Array<Parameters<TravelService['serializeExpense']>[0]>;
    itinerary?: Array<Parameters<TravelService['serializeItinerary']>[0]>;
    settlements?: Array<Parameters<TravelService['serializeSettlement']>[0]>;
  }): TravelTripRecord {
    const countries = Array.isArray(trip.countries)
      ? trip.countries.map((c) => String(c)).filter(Boolean)
      : [trip.destination];
    const participants = Array.isArray(trip.participants)
      ? (trip.participants as unknown as TravelParticipant[])
      : [{ id: 'self', name: 'Saya', isSelf: true }];

    return {
      id: trip.id,
      name: trip.name,
      destination: trip.destination,
      countries: countries.length > 0 ? countries : [trip.destination],
      startDate: trip.startDate.toISOString().slice(0, 10),
      endDate: trip.endDate.toISOString().slice(0, 10),
      homeCurrency: trip.homeCurrency,
      defaultLocalCurrency: trip.defaultLocalCurrency,
      totalBudget: toFixedMoneyString(trip.totalBudget.toString()),
      dailyBudget: trip.dailyBudget ? toFixedMoneyString(trip.dailyBudget.toString()) : null,
      cashPocketInitial: toFixedMoneyString(trip.cashPocketInitial.toString()),
      cashPocketCurrency: trip.cashPocketCurrency,
      status: trip.status as TravelTripStatus,
      participants:
        participants.length > 0 ? participants : [{ id: 'self', name: 'Saya', isSelf: true }],
      coverEmoji: trip.coverEmoji,
      color: trip.color,
      note: trip.note,
      expenses: (trip.expenses ?? []).map((e) => this.serializeExpense(e)),
      itinerary: (trip.itinerary ?? []).map((i) => this.serializeItinerary(i)),
      settlements: (trip.settlements ?? []).map((s) => this.serializeSettlement(s)),
    };
  }

  private serializeExpense(exp: {
    id: string;
    title: string;
    category: string;
    amount: { toString(): string };
    currency: string;
    exchangeRate: { toString(): string };
    homeAmount: { toString(): string };
    isCustomRate: boolean;
    date: Date;
    spreadDays: number;
    paymentMethod: string;
    country: string | null;
    location: string | null;
    note: string | null;
    receiptSummary: string | null;
    paidByParticipantId: string;
    splitType: string;
    splits: Prisma.JsonValue;
    itineraryItemId: string | null;
    linkedTransactionId: string | null;
  }): TravelExpenseRecord {
    return {
      id: exp.id,
      title: exp.title,
      category: exp.category as TravelExpenseCategory,
      amount: toFixedMoneyString(exp.amount.toString()),
      currency: exp.currency,
      exchangeRate: exp.exchangeRate.toString(),
      homeAmount: toFixedMoneyString(exp.homeAmount.toString()),
      isCustomRate: exp.isCustomRate,
      date: exp.date.toISOString().slice(0, 10),
      spreadDays: exp.spreadDays,
      paymentMethod: exp.paymentMethod as TravelPaymentMethod,
      country: exp.country,
      location: exp.location,
      note: exp.note,
      receiptSummary: exp.receiptSummary,
      paidByParticipantId: exp.paidByParticipantId,
      splitType: exp.splitType as TravelSplitType,
      splits: Array.isArray(exp.splits)
        ? (exp.splits as unknown as TravelExpenseSplitItem[])
        : [],
      itineraryItemId: exp.itineraryItemId,
      linkedTransactionId: exp.linkedTransactionId,
    };
  }

  private serializeItinerary(item: {
    id: string;
    dayNumber: number;
    date: Date | null;
    title: string;
    category: string;
    location: string | null;
    plannedAmount: { toString(): string };
    currency: string;
    exchangeRate: { toString(): string };
    plannedHomeAmount: { toString(): string };
    note: string | null;
    isRealized: boolean;
  }): TravelItineraryRecord {
    return {
      id: item.id,
      dayNumber: item.dayNumber,
      date: item.date ? item.date.toISOString().slice(0, 10) : null,
      title: item.title,
      category: item.category as TravelExpenseCategory,
      location: item.location,
      plannedAmount: toFixedMoneyString(item.plannedAmount.toString()),
      currency: item.currency,
      exchangeRate: item.exchangeRate.toString(),
      plannedHomeAmount: toFixedMoneyString(item.plannedHomeAmount.toString()),
      note: item.note,
      isRealized: item.isRealized,
    };
  }

  private serializeSettlement(s: {
    id: string;
    fromParticipantId: string;
    toParticipantId: string;
    amount: { toString(): string };
    date: Date;
    note: string | null;
  }): TravelSettlementRecord {
    return {
      id: s.id,
      fromParticipantId: s.fromParticipantId,
      toParticipantId: s.toParticipantId,
      amount: toFixedMoneyString(s.amount.toString()),
      date: s.date.toISOString().slice(0, 10),
      note: s.note,
    };
  }
}
