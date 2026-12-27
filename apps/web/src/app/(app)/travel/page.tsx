'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  Cloud,
  CloudOff,
  Download,
  Lock,
  MapPin,
  Pencil,
  Plane,
  Plus,
  ReceiptText,
  Search,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  TRAVEL_CATEGORY_LIST,
  TRAVEL_CATEGORY_MAP,
  TRAVEL_PAYMENT_METHOD_LABELS,
  formatCurrency,
  type CreateTravelExpenseInput,
  type CreateTravelItineraryItemInput,
  type CreateTravelSettlementInput,
  type CreateTravelTripInput,
  type TravelExpenseCategory,
  type TravelExpenseRecord,
  type TravelItineraryRecord,
  type TravelPaymentMethod,
} from '@fintrack/shared';
import type { TravelTripWithAnalyticsDto } from '@fintrack/api-client';
import {
  createDemoJapanTrip,
  downloadTripCsvClient,
  loadTravelTrips,
  removeItineraryItem,
  removeSettlement,
  removeTravelExpense,
  removeTravelTrip,
  saveNewItineraryItem,
  saveNewSettlement,
  saveNewTravelExpense,
  saveNewTravelTrip,
  saveUpdatedTravelExpense,
  saveUpdatedTravelTrip,
  toggleItineraryItemRealized,
  type TravelSyncMode,
} from '@/lib/travel-storage';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';
import { TripFormModal } from '@/components/travel/trip-form-modal';
import { TravelExpenseModal } from '@/components/travel/travel-expense-modal';
import { TravelAnalyticsTab } from '@/components/travel/travel-analytics-tab';
import { TravelItineraryTab } from '@/components/travel/travel-itinerary-tab';
import { TravelSplitTab } from '@/components/travel/travel-split-tab';

type TravelTab = 'diary' | 'analytics' | 'itinerary' | 'split';

const STATUS_LABELS = {
  PLANNING: 'Direncanakan',
  ACTIVE: 'Berlangsung',
  COMPLETED: 'Selesai',
} as const;

export default function TravelBudgetPage() {
  const { toast, displayMoney, triggerRefresh } = useAppContext();

  const [trips, setTrips] = useState<TravelTripWithAnalyticsDto[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [syncMode, setSyncMode] = useState<TravelSyncMode>('cloud');
  const [loading, setLoading] = useState(true);
  const [creatingDemo, setCreatingDemo] = useState(false);

  const [activeTab, setActiveTab] = useState<TravelTab>('diary');
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<TravelTripWithAnalyticsDto | null>(null);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<TravelExpenseRecord | null>(null);
  const [prefillItinerary, setPrefillItinerary] = useState<TravelItineraryRecord | null>(null);
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState(false);

  // Diary filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<TravelExpenseCategory | 'ALL'>('ALL');
  const [filterMethod, setFilterMethod] = useState<TravelPaymentMethod | 'ALL'>('ALL');

  const refreshTrips = useCallback(async (keepSelectedId?: string | null) => {
    setLoading(true);
    try {
      const res = await loadTravelTrips();
      setTrips(res.trips);
      setSyncMode(res.mode);
      setSelectedTripId((prev) => {
        const preferred = keepSelectedId ?? prev;
        if (preferred && res.trips.some((t) => t.id === preferred)) return preferred;
        return res.trips[0]?.id ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshTrips();
  }, [refreshTrips]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === selectedTripId) ?? trips[0] ?? null,
    [trips, selectedTripId],
  );

  // Filter & group expenses chronologically for Travel Diary (Trabee Pocket + TravelSpend)
  const groupedExpenses = useMemo(() => {
    if (!activeTrip) return [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = activeTrip.expenses.filter((e) => {
      if (filterCategory !== 'ALL' && e.category !== filterCategory) return false;
      if (filterMethod !== 'ALL' && e.paymentMethod !== filterMethod) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.location?.toLowerCase().includes(q) ?? false) ||
        (e.country?.toLowerCase().includes(q) ?? false) ||
        (e.note?.toLowerCase().includes(q) ?? false)
      );
    });

    const groups = new Map<string, TravelExpenseRecord[]>();
    filtered
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .forEach((exp) => {
        const key = exp.date.slice(0, 10);
        const list = groups.get(key) ?? [];
        list.push(exp);
        groups.set(key, list);
      });

    return Array.from(groups.entries()).map(([date, items]) => ({
      date,
      items,
      dayTotalHome: items.reduce((acc, i) => acc + (Number(i.homeAmount) || 0), 0),
    }));
  }, [activeTrip, searchQuery, filterCategory, filterMethod]);

  async function handleSaveTrip(input: CreateTravelTripInput, editingId: string | null) {
    try {
      if (editingId) {
        const res = await saveUpdatedTravelTrip(editingId, input);
        setSyncMode(res.mode);
        toast('Perjalanan berhasil diperbarui!', 'success');
        await refreshTrips(res.trip.id);
      } else {
        const res = await saveNewTravelTrip(input);
        setSyncMode(res.mode);
        toast('Perjalanan baru siap dilacak!', 'success');
        await refreshTrips(res.trip.id);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan perjalanan', 'error');
    }
  }

  async function handleDeleteActiveTrip() {
    if (!activeTrip) return;
    try {
      const mode = await removeTravelTrip(activeTrip.id);
      setSyncMode(mode);
      setConfirmDeleteTrip(false);
      toast(`Perjalanan "${activeTrip.name}" dihapus.`, 'info');
      await refreshTrips(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus perjalanan', 'error');
    }
  }

  async function handleSaveExpense(input: CreateTravelExpenseInput, editingId: string | null) {
    if (!activeTrip) return;
    try {
      if (editingId) {
        const res = await saveUpdatedTravelExpense(activeTrip.id, editingId, input);
        setSyncMode(res.mode);
        toast('Pengeluaran perjalanan diperbarui!', 'success');
      } else {
        const res = await saveNewTravelExpense(activeTrip.id, input);
        setSyncMode(res.mode);
        toast(
          input.syncToMainWallet
            ? 'Pengeluaran dicatat & disinkronkan ke Dompet Utama!'
            : 'Pengeluaran perjalanan dicatat!',
          'success',
        );
        if (input.syncToMainWallet) triggerRefresh();
      }
      await refreshTrips(activeTrip.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran', 'error');
    }
  }

  async function handleDeleteExpense(expenseId: string) {
    if (!activeTrip) return;
    const mode = await removeTravelExpense(activeTrip.id, expenseId);
    setSyncMode(mode);
    toast('Pengeluaran travel dihapus.', 'info');
    await refreshTrips(activeTrip.id);
  }

  async function handleAddItinerary(input: CreateTravelItineraryItemInput) {
    if (!activeTrip) return;
    const res = await saveNewItineraryItem(activeTrip.id, input);
    setSyncMode(res.mode);
    toast('Rencana itinerary ditambahkan!', 'success');
    await refreshTrips(activeTrip.id);
  }

  async function handleToggleItinerary(itemId: string, nextVal: boolean) {
    if (!activeTrip) return;
    const mode = await toggleItineraryItemRealized(activeTrip.id, itemId, nextVal);
    setSyncMode(mode);
    await refreshTrips(activeTrip.id);
  }

  async function handleDeleteItinerary(itemId: string) {
    if (!activeTrip) return;
    const mode = await removeItineraryItem(activeTrip.id, itemId);
    setSyncMode(mode);
    toast('Item itinerary dihapus.', 'info');
    await refreshTrips(activeTrip.id);
  }

  async function handleAddSettlement(input: CreateTravelSettlementInput) {
    if (!activeTrip) return;
    const res = await saveNewSettlement(activeTrip.id, input);
    setSyncMode(res.mode);
    toast('Pelunasan patungan berhasil dicatat!', 'success');
    await refreshTrips(activeTrip.id);
  }

  async function handleDeleteSettlement(settlementId: string) {
    if (!activeTrip) return;
    const mode = await removeSettlement(activeTrip.id, settlementId);
    setSyncMode(mode);
    toast('Catatan pelunasan dihapus.', 'info');
    await refreshTrips(activeTrip.id);
  }

  async function handleCreateDemo() {
    setCreatingDemo(true);
    try {
      const res = await createDemoJapanTrip();
      setSyncMode(res.mode);
      toast('Contoh "Liburan Tokyo & Kyoto" siap dieksplorasi!', 'success');
      await refreshTrips(res.trip.id);
    } finally {
      setCreatingDemo(false);
    }
  }

  const participantNameMap = useMemo(() => {
    if (!activeTrip) return new Map<string, string>();
    return new Map(activeTrip.participants.map((p) => [p.id, p.name]));
  }, [activeTrip]);

  // SVG Ring metrics for TravelSpend-inspired hero card
  const ringPct = activeTrip ? Math.min(100, Math.max(0, activeTrip.analytics.budgetPercentage)) : 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - ringPct / 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="ios-title text-2xl sm:text-3xl">Travel Budget</h1>
            <span
              title={
                syncMode === 'cloud'
                  ? 'Tersinkronisasi dengan server Finance Fleur'
                  : 'Mode Offline / Lokal — data aman tersimpan di perangkat'
              }
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                syncMode === 'cloud'
                  ? 'bg-income/15 text-income border border-income/30'
                  : 'bg-warning/15 text-warning border border-warning/30'
              }`}
            >
              {syncMode === 'cloud' ? (
                <>
                  <Cloud className="h-3 w-3" /> Cloud
                </>
              ) : (
                <>
                  <CloudOff className="h-3 w-3" /> Offline Lokal
                </>
              )}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Budget harian dinamis, sebar biaya multi-hari, kantong tunai vs kartu, itinerary
            planned vs actual, scan struk otomatis, dan split grup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {trips.length === 0 && (
            <Button
              type="button"
              variant="secondary"
              disabled={creatingDemo}
              onClick={() => void handleCreateDemo()}
            >
              <Sparkles className="h-4 w-4 text-primary" />
              {creatingDemo ? 'Membuat Contoh...' : 'Coba Contoh Trip Jepang'}
            </Button>
          )}
          <Button
            type="button"
            variant="indigo"
            onClick={() => {
              setEditingTrip(null);
              setTripModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Perjalanan Baru
          </Button>
        </div>
      </div>

      {/* Trip Selector Strip */}
      {trips.length > 0 && (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {trips.map((t) => {
            const isActive = activeTrip?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTripId(t.id);
                  setConfirmDeleteTrip(false);
                }}
                className={`shrink-0 flex items-center gap-2.5 rounded-2xl px-4 py-2.5 text-left transition-all ${
                  isActive
                    ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-ios-obsidian'
                    : 'ios-glass-pill text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="text-xl leading-none">{t.coverEmoji}</span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate max-w-[160px]">{t.name}</p>
                  <p
                    className={`text-[10px] tabular-nums ${
                      isActive ? 'text-white/75' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {t.analytics.budgetPercentage}% terpakai • {t.analytics.totalDays} hari
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <Card className="py-12 text-center text-sm text-[var(--text-secondary)]">
          Memuat data perjalanan...
        </Card>
      ) : !activeTrip ? (
        <EmptyState
          title="Belum ada rencana perjalanan"
          description="Buat trip pertama Anda untuk melacak budget harian dinamis, multi-mata uang, kantong tunai vs kartu, itinerary, dan patungan grup."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button
                type="button"
                variant="indigo"
                onClick={() => {
                  setEditingTrip(null);
                  setTripModalOpen(true);
                }}
              >
                <Plane className="h-4 w-4" />
                Buat Perjalanan Pertama
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={creatingDemo}
                onClick={() => void handleCreateDemo()}
              >
                <Sparkles className="h-4 w-4 text-primary" />
                Muat Contoh Trip Jepang
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {/* Hero Budget Ring Card (TravelSpend Base + Quick Actions) */}
          <Card className="ios-indigo-glass text-white space-y-5">
            <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-2xl backdrop-blur-md">
                  {activeTrip.coverEmoji}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                      {activeTrip.name}
                    </h2>
                    <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                      {STATUS_LABELS[activeTrip.status]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs sm:text-sm text-white/80">
                    {activeTrip.destination} • {activeTrip.startDate} s/d {activeTrip.endDate} (
                    {activeTrip.analytics.totalDays} hari) • {activeTrip.participants.length} peserta
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="bg-white text-[#0B0D14] hover:bg-white/90 border-0"
                  onClick={() => {
                    setEditingExpense(null);
                    setPrefillItinerary(null);
                    setExpenseModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Tambah Biaya
                </Button>
                <button
                  type="button"
                  onClick={() => downloadTripCsvClient(activeTrip)}
                  title="Ekspor CSV"
                  className="rounded-full bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTrip(activeTrip);
                    setTripModalOpen(true);
                  }}
                  title="Edit Perjalanan"
                  aria-label="Edit Perjalanan"
                  className="rounded-full bg-white/15 hover:bg-white/25 p-2 transition-colors"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTrip((v) => !v)}
                  title="Hapus Perjalanan"
                  aria-label="Hapus Perjalanan"
                  className="rounded-full bg-white/15 hover:bg-expense/80 p-2 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {confirmDeleteTrip && (
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/35 border border-white/20 px-4 py-2.5 text-xs">
                <span>Hapus perjalanan &ldquo;{activeTrip.name}&rdquo; beserta seluruh catatannya?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTrip(false)}
                    className="rounded-full bg-white/15 px-3 py-1 font-semibold"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteActiveTrip()}
                    className="rounded-full bg-expense px-3 py-1 font-semibold text-white"
                  >
                    Ya, Hapus
                  </button>
                </div>
              </div>
            )}

            {/* Progress Ring + 4 Dynamic KPIs */}
            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-3 flex items-center gap-4">
                <div className="relative h-28 w-28 shrink-0">
                  <svg className="h-full w-full -rotate-90" viewBox="0 0 110 110">
                    <circle
                      cx="55"
                      cy="55"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.18)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="55"
                      cy="55"
                      r={ringRadius}
                      fill="none"
                      stroke={
                        activeTrip.analytics.budgetLevel === 'EXCEEDED_100'
                          ? '#FF6961'
                          : activeTrip.analytics.budgetLevel === 'WARNING_80'
                            ? '#FFD60A'
                            : '#34D399'
                      }
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-lg font-bold tabular-nums">
                      {Math.round(activeTrip.analytics.budgetPercentage)}%
                    </span>
                    <span className="text-[10px] text-white/75">Terpakai</span>
                  </div>
                </div>
                <div className="space-y-1 text-xs">
                  <p className="text-white/70">Total Budget</p>
                  <p className="text-base font-bold tabular-nums">
                    {displayMoney(activeTrip.analytics.totalBudget, activeTrip.homeCurrency)}
                  </p>
                  <p className="text-[11px] text-white/75">
                    Sisa {activeTrip.analytics.remainingDays} dari {activeTrip.analytics.totalDays}{' '}
                    hari
                  </p>
                </div>
              </div>

              <div className="md:col-span-9 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl bg-white/10 backdrop-blur-md p-3">
                  <span className="text-[11px] text-white/75">Terpakai</span>
                  <p className="mt-1 text-sm sm:text-base font-bold tabular-nums">
                    {displayMoney(activeTrip.analytics.totalSpent, activeTrip.homeCurrency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 backdrop-blur-md p-3">
                  <span className="text-[11px] text-white/75">Sisa Budget</span>
                  <p
                    className={`mt-1 text-sm sm:text-base font-bold tabular-nums ${
                      activeTrip.analytics.remainingBudget < 0 ? 'text-rose-200' : 'text-emerald-200'
                    }`}
                  >
                    {displayMoney(activeTrip.analytics.remainingBudget, activeTrip.homeCurrency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 backdrop-blur-md p-3">
                  <span className="text-[11px] text-white/75">Jatah Harian Dinamis</span>
                  <p className="mt-1 text-sm sm:text-base font-bold tabular-nums">
                    {displayMoney(activeTrip.analytics.dynamicDailyBudget, activeTrip.homeCurrency)}
                  </p>
                  <span className="text-[10px] text-white/65">
                    Target awal:{' '}
                    {formatCurrency(activeTrip.analytics.plannedDailyBudget, activeTrip.homeCurrency)}
                  </span>
                </div>
                <div className="rounded-2xl bg-white/10 backdrop-blur-md p-3">
                  <span className="text-[11px] text-white/75">Rata-rata / Hari</span>
                  <p className="mt-1 text-sm sm:text-base font-bold tabular-nums">
                    {displayMoney(activeTrip.analytics.averageDailySpend, activeTrip.homeCurrency)}
                  </p>
                  <span className="text-[10px] text-white/65">
                    {activeTrip.expenses.length} transaksi
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* 4-Tab Navigation Bar */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['diary', 'Log Perjalanan', BookOpen],
                ['analytics', 'Analitik & Kantong', BarChart3],
                ['itinerary', 'Itinerary & Rencana', CalendarDays],
                ['split', `Split & Pelunasan (${activeTrip.participants.length})`, Users],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                  activeTab === id
                    ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-ios-obsidian'
                    : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Tab 1: Travel Diary / Expense Log */}
          {activeTab === 'diary' && (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-5 relative">
                    <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      type="text"
                      placeholder="Cari merchant, lokasi, negara, atau catatan..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-2xl border border-border pl-9 pr-3 py-2 text-sm"
                    />
                  </div>
                  <select
                    value={filterCategory}
                    onChange={(e) =>
                      setFilterCategory(e.target.value as TravelExpenseCategory | 'ALL')
                    }
                    className="sm:col-span-4 rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
                  >
                    <option value="ALL">Semua Kategori</option>
                    {TRAVEL_CATEGORY_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterMethod}
                    onChange={(e) =>
                      setFilterMethod(e.target.value as TravelPaymentMethod | 'ALL')
                    }
                    className="sm:col-span-3 rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
                  >
                    <option value="ALL">Semua Kantong Bayar</option>
                    {(['CASH', 'CARD', 'EWALLET', 'TRANSFER'] as TravelPaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {TRAVEL_PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </Card>

              {groupedExpenses.length === 0 ? (
                <EmptyState
                  title="Belum ada pengeluaran perjalanan"
                  description="Catat pengeluaran pertama Anda — dukung multi-mata uang, scan struk otomatis, sebar biaya hotel lintas hari, dan patungan grup."
                  action={
                    <Button
                      type="button"
                      variant="indigo"
                      onClick={() => {
                        setEditingExpense(null);
                        setPrefillItinerary(null);
                        setExpenseModalOpen(true);
                      }}
                    >
                      <Plus className="h-4 w-4" />
                      Catat Pengeluaran Pertama
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {groupedExpenses.map((group) => (
                    <Card key={group.date} className="space-y-3">
                      <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2 text-xs">
                        <span className="font-bold text-[var(--text-primary)]">{group.date}</span>
                        <span className="font-bold tabular-nums text-primary">
                          Total hari ini: {displayMoney(group.dayTotalHome, activeTrip.homeCurrency)}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {group.items.map((exp) => {
                          const cat = TRAVEL_CATEGORY_MAP[exp.category];
                          const payerName =
                            participantNameMap.get(exp.paidByParticipantId) ??
                            exp.paidByParticipantId;
                          return (
                            <div
                              key={exp.id}
                              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 p-3.5"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <span
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-lg"
                                  style={{ backgroundColor: `${cat.color}20` }}
                                >
                                  {cat.emoji}
                                </span>
                                <div className="min-w-0 space-y-1">
                                  <p className="font-bold text-sm leading-snug">{exp.title}</p>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                                    <span className="rounded-full bg-surface px-2 py-0.5 border border-[var(--hairline)]">
                                      {cat.label}
                                    </span>
                                    <span className="rounded-full bg-surface px-2 py-0.5 border border-[var(--hairline)]">
                                      {TRAVEL_PAYMENT_METHOD_LABELS[exp.paymentMethod].split(' ')[0]}
                                    </span>
                                    {exp.spreadDays > 1 && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 text-primary px-2 py-0.5 font-semibold">
                                        <CalendarRange className="h-3 w-3" />
                                        Sebar {exp.spreadDays} hari
                                      </span>
                                    )}
                                    {exp.isCustomRate && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-warning/15 text-warning px-2 py-0.5 font-semibold">
                                        <Lock className="h-3 w-3" />
                                        Kurs Dikunci
                                      </span>
                                    )}
                                    {exp.splitType !== 'NONE' && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-income/15 text-income px-2 py-0.5 font-semibold">
                                        <Users className="h-3 w-3" />
                                        {payerName} • {exp.splits.length} org
                                      </span>
                                    )}
                                    {exp.linkedTransactionId && (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 text-primary px-2 py-0.5 font-semibold">
                                        <Wallet className="h-3 w-3" />
                                        Sinkron Dompet
                                      </span>
                                    )}
                                  </div>
                                  {(exp.location || exp.country || exp.note || exp.receiptSummary) && (
                                    <p className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-2">
                                      {(exp.location || exp.country) && (
                                        <span className="inline-flex items-center gap-0.5">
                                          <MapPin className="h-3 w-3" />
                                          {[exp.location, exp.country].filter(Boolean).join(', ')}
                                        </span>
                                      )}
                                      {exp.receiptSummary && (
                                        <span className="inline-flex items-center gap-0.5 text-primary">
                                          <ReceiptText className="h-3 w-3" />
                                          Scan Struk
                                        </span>
                                      )}
                                      {exp.note && <span>• {exp.note}</span>}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <div className="text-right tabular-nums">
                                  <p className="text-sm font-bold">
                                    {displayMoney(exp.homeAmount, activeTrip.homeCurrency)}
                                  </p>
                                  {exp.currency.toUpperCase() !==
                                    activeTrip.homeCurrency.toUpperCase() && (
                                    <p className="text-[11px] text-[var(--text-secondary)]">
                                      {formatCurrency(exp.amount, exp.currency)}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpense(exp);
                                    setPrefillItinerary(null);
                                    setExpenseModalOpen(true);
                                  }}
                                  aria-label={`Ubah ${exp.title}`}
                                  className="ios-glass-pill rounded-full p-1.5 text-[var(--text-secondary)] hover:text-primary"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteExpense(exp.id)}
                                  aria-label={`Hapus ${exp.title}`}
                                  className="ios-glass-pill rounded-full p-1.5 text-[var(--text-secondary)] hover:text-expense"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Analytics & Payment Pockets */}
          {activeTab === 'analytics' && (
            <TravelAnalyticsTab
              analytics={activeTrip.analytics}
              homeCurrency={activeTrip.homeCurrency}
            />
          )}

          {/* Tab 3: Itinerary & Planned vs Actual */}
          {activeTab === 'itinerary' && (
            <TravelItineraryTab
              trip={activeTrip}
              analytics={activeTrip.analytics}
              onAddItem={handleAddItinerary}
              onToggleRealized={handleToggleItinerary}
              onDeleteItem={handleDeleteItinerary}
              onRealizeToExpense={(item) => {
                setEditingExpense(null);
                setPrefillItinerary(item);
                setExpenseModalOpen(true);
              }}
            />
          )}

          {/* Tab 4: Group Split & Settlement Ledger */}
          {activeTab === 'split' && (
            <TravelSplitTab
              trip={activeTrip}
              analytics={activeTrip.analytics}
              onAddSettlement={handleAddSettlement}
              onDeleteSettlement={handleDeleteSettlement}
            />
          )}
        </>
      )}

      {/* Modals */}
      <TripFormModal
        open={tripModalOpen}
        editingTrip={editingTrip}
        onClose={() => setTripModalOpen(false)}
        onSubmit={handleSaveTrip}
      />

      {activeTrip && (
        <TravelExpenseModal
          open={expenseModalOpen}
          trip={activeTrip}
          editingExpense={editingExpense}
          prefillItinerary={prefillItinerary}
          onClose={() => {
            setExpenseModalOpen(false);
            setEditingExpense(null);
            setPrefillItinerary(null);
          }}
          onSubmit={handleSaveExpense}
        />
      )}
    </div>
  );
}
