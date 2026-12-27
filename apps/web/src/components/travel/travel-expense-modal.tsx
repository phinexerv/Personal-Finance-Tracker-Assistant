'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  Camera,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  Unlock,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  TRAVEL_CATEGORY_LIST,
  TRAVEL_PAYMENT_METHOD_LABELS,
  convertToHomeAmount,
  formatCurrency,
  type CreateTravelExpenseInput,
  type TravelExpenseCategory,
  type TravelExpenseRecord,
  type TravelExpenseSplitItem,
  type TravelItineraryRecord,
  type TravelPaymentMethod,
  type TravelSplitType,
  type TravelTripRecord,
} from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import {
  WORLD_CURRENCIES,
  computeCrossRate,
  fetchLiveUsdRates,
  formatExchangeRateNumber,
} from '@/lib/currency-rates';
import { useAppContext } from '@/components/providers';
import { Button } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

interface WalletOption {
  id: string;
  name: string;
  currency: string;
}

interface ExpenseCategoryOption {
  id: string;
  name: string;
}

export function TravelExpenseModal({
  open,
  trip,
  editingExpense,
  prefillItinerary,
  onClose,
  onSubmit,
}: {
  open: boolean;
  trip: TravelTripRecord;
  editingExpense: TravelExpenseRecord | null;
  prefillItinerary: TravelItineraryRecord | null;
  onClose: () => void;
  onSubmit: (input: CreateTravelExpenseInput, editingExpenseId: string | null) => Promise<void>;
}) {
  const { toast } = useAppContext();
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TravelExpenseCategory>('FOOD');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(trip.defaultLocalCurrency || trip.homeCurrency);
  const [exchangeRate, setExchangeRate] = useState('1');
  const [isCustomRate, setIsCustomRate] = useState(false);
  const [usdRates, setUsdRates] = useState<Record<string, number> | null>(null);
  const [loadingRate, setLoadingRate] = useState(false);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [spreadDays, setSpreadDays] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<TravelPaymentMethod>('CASH');
  const [country, setCountry] = useState(trip.countries[0] || trip.destination);
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [receiptSummary, setReceiptSummary] = useState('');
  const [scanningReceipt, setScanningReceipt] = useState(false);

  // Split state (Tricount + Splitwise subgroup)
  const [paidByParticipantId, setPaidByParticipantId] = useState(
    trip.participants[0]?.id || 'self',
  );
  const [splitType, setSplitType] = useState<TravelSplitType>('NONE');
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>(
    trip.participants.map((p) => p.id),
  );
  const [customSplitValues, setCustomSplitValues] = useState<Record<string, string>>({});

  // Optional native sync to Finance Fleur main wallet
  const [syncToMainWallet, setSyncToMainWallet] = useState(false);
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [mainCategories, setMainCategories] = useState<ExpenseCategoryOption[]>([]);
  const [mainAccountId, setMainAccountId] = useState('');
  const [mainCategoryId, setMainCategoryId] = useState('');

  const [saving, setSaving] = useState(false);

  // Load FX rates & FinTrack wallets on open
  useEffect(() => {
    if (!open) return;
    setLoadingRate(true);
    fetchLiveUsdRates()
      .then((snap) => setUsdRates(snap.rates))
      .catch(() => undefined)
      .finally(() => setLoadingRate(false));

    Promise.all([
      apiClient.getAccounts().catch(() => ({ accounts: [] })),
      apiClient.getCategories('EXPENSE').catch(() => []),
    ]).then(([accRes, catRes]) => {
      const accs = (accRes.accounts as unknown as WalletOption[]) ?? [];
      const cats = (catRes as unknown as ExpenseCategoryOption[]) ?? [];
      setWallets(accs);
      setMainCategories(cats);
      if (accs[0]) setMainAccountId((prev) => prev || accs[0].id);
      if (cats[0]) {
        const travelCat = cats.find((c) => /travel|liburan|wisata|jalan/i.test(c.name));
        setMainCategoryId((prev) => prev || travelCat?.id || cats[0].id);
      }
    });
  }, [open]);

  // Populate fields when opening for add/edit/itinerary-realization
  useEffect(() => {
    if (!open) return;
    if (editingExpense) {
      setTitle(editingExpense.title);
      setCategory(editingExpense.category);
      setAmount(String(Number(editingExpense.amount) || ''));
      setCurrency(editingExpense.currency);
      setExchangeRate(String(Number(editingExpense.exchangeRate) || 1));
      setIsCustomRate(editingExpense.isCustomRate);
      setDate(editingExpense.date.slice(0, 10));
      setSpreadDays(editingExpense.spreadDays || 1);
      setPaymentMethod(editingExpense.paymentMethod);
      setCountry(editingExpense.country || trip.countries[0] || trip.destination);
      setLocation(editingExpense.location ?? '');
      setNote(editingExpense.note ?? '');
      setReceiptSummary(editingExpense.receiptSummary ?? '');
      setPaidByParticipantId(editingExpense.paidByParticipantId || trip.participants[0]?.id || 'self');
      setSplitType(editingExpense.splitType);
      const splitIds =
        editingExpense.splits.length > 0
          ? editingExpense.splits.map((s) => s.participantId)
          : trip.participants.map((p) => p.id);
      setSelectedParticipantIds(splitIds);
      const valMap: Record<string, string> = {};
      editingExpense.splits.forEach((s) => {
        if (editingExpense.splitType === 'EXACT' && s.amount !== undefined) {
          valMap[s.participantId] = String(s.amount);
        } else if (editingExpense.splitType === 'PERCENTAGE' && s.percentage !== undefined) {
          valMap[s.participantId] = String(s.percentage);
        } else if (editingExpense.splitType === 'SHARES' && s.shares !== undefined) {
          valMap[s.participantId] = String(s.shares);
        }
      });
      setCustomSplitValues(valMap);
      setSyncToMainWallet(false);
    } else if (prefillItinerary) {
      setTitle(prefillItinerary.title);
      setCategory(prefillItinerary.category);
      setAmount(String(Number(prefillItinerary.plannedAmount) || ''));
      setCurrency(prefillItinerary.currency || trip.defaultLocalCurrency);
      setExchangeRate(String(Number(prefillItinerary.exchangeRate) || 1));
      setIsCustomRate(false);
      setDate(
        prefillItinerary.date
          ? prefillItinerary.date.slice(0, 10)
          : trip.startDate.slice(0, 10),
      );
      setSpreadDays(1);
      setPaymentMethod('CASH');
      setCountry(trip.countries[0] || trip.destination);
      setLocation(prefillItinerary.location ?? '');
      setNote(prefillItinerary.note ?? '');
      setReceiptSummary('');
      setPaidByParticipantId(trip.participants[0]?.id || 'self');
      setSplitType(trip.participants.length > 1 ? 'EQUAL' : 'NONE');
      setSelectedParticipantIds(trip.participants.map((p) => p.id));
      setCustomSplitValues({});
      setSyncToMainWallet(false);
    } else {
      setTitle('');
      setCategory('FOOD');
      setAmount('');
      setCurrency(trip.defaultLocalCurrency || trip.homeCurrency);
      setIsCustomRate(false);
      setDate(new Date().toISOString().slice(0, 10));
      setSpreadDays(1);
      setPaymentMethod('CASH');
      setCountry(trip.countries[0] || trip.destination);
      setLocation('');
      setNote('');
      setReceiptSummary('');
      setPaidByParticipantId(trip.participants[0]?.id || 'self');
      setSplitType(trip.participants.length > 1 ? 'EQUAL' : 'NONE');
      setSelectedParticipantIds(trip.participants.map((p) => p.id));
      setCustomSplitValues({});
      setSyncToMainWallet(false);
    }
  }, [open, editingExpense, prefillItinerary, trip]);

  // Auto-update exchangeRate when currency changes (unless user locked custom rate)
  useEffect(() => {
    if (!open || isCustomRate) return;
    if (currency.toUpperCase() === trip.homeCurrency.toUpperCase()) {
      setExchangeRate('1');
      return;
    }
    if (usdRates) {
      const rate = computeCrossRate(usdRates, currency, trip.homeCurrency);
      setExchangeRate(rate >= 10 ? rate.toFixed(2) : rate.toFixed(4));
    }
  }, [open, currency, trip.homeCurrency, usdRates, isCustomRate]);

  const previewHomeAmount = useMemo(() => {
    const numAmt = Number(amount);
    const numRate = Number(exchangeRate);
    if (!Number.isFinite(numAmt) || numAmt <= 0 || !Number.isFinite(numRate) || numRate <= 0) {
      return 0;
    }
    return Number(convertToHomeAmount(numAmt, numRate));
  }, [amount, exchangeRate]);

  if (!open) return null;

  async function handleReceiptFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanningReceipt(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const result = await apiClient.scanReceipt(fd);
      if (result.suggestion.merchant) setTitle(result.suggestion.merchant);
      if (result.suggestion.amount) setAmount(result.suggestion.amount);
      if (result.suggestion.currency) setCurrency(result.suggestion.currency.toUpperCase());
      if (result.suggestion.date) setDate(result.suggestion.date.slice(0, 10));
      if (result.receipt.merchantAddress) setLocation(result.receipt.merchantAddress);
      if (result.receipt.paymentMethod) {
        const pm = result.receipt.paymentMethod.toLowerCase();
        if (/card|visa|master|debit|credit|kartu/.test(pm)) setPaymentMethod('CARD');
        else if (/qris|gopay|ovo|dana|wallet|alipay|wechat/.test(pm)) setPaymentMethod('EWALLET');
        else if (/cash|tunai/.test(pm)) setPaymentMethod('CASH');
      }
      setReceiptSummary(result.suggestion.note.slice(0, 480));
      if (!note) setNote(result.suggestion.note.slice(0, 400));
      toast('Struk berhasil dipindai oleh AI! Periksa detail sebelum simpan.', 'success');
    } catch {
      toast('Gagal memindai struk — silakan isi manual (mode offline didukung).', 'error');
    } finally {
      setScanningReceipt(false);
      if (receiptInputRef.current) receiptInputRef.current.value = '';
    }
  }

  function toggleParticipant(pid: string) {
    setSelectedParticipantIds((prev) => {
      if (prev.includes(pid)) {
        return prev.length > 1 ? prev.filter((id) => id !== pid) : prev;
      }
      return [...prev, pid];
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !amount || Number(amount) <= 0) return;

    const splits: TravelExpenseSplitItem[] =
      splitType === 'NONE'
        ? []
        : selectedParticipantIds.map((pid) => {
            const rawVal = Number(customSplitValues[pid] ?? 0);
            if (splitType === 'EXACT') return { participantId: pid, amount: rawVal };
            if (splitType === 'PERCENTAGE') {
              return {
                participantId: pid,
                percentage:
                  rawVal > 0 ? rawVal : Math.round((100 / selectedParticipantIds.length) * 10) / 10,
              };
            }
            if (splitType === 'SHARES') {
              return { participantId: pid, shares: rawVal > 0 ? rawVal : 1 };
            }
            return { participantId: pid };
          });

    setSaving(true);
    try {
      await onSubmit(
        {
          title: title.trim(),
          category,
          amount,
          currency,
          exchangeRate: exchangeRate || '1',
          isCustomRate,
          date: new Date(`${date}T00:00:00Z`),
          spreadDays,
          paymentMethod,
          country: country.trim() || trip.countries[0],
          location: location.trim() || undefined,
          note: note.trim() || undefined,
          receiptSummary: receiptSummary.trim() || undefined,
          paidByParticipantId,
          splitType: trip.participants.length > 1 ? splitType : 'NONE',
          splits: trip.participants.length > 1 ? splits : [],
          itineraryItemId: prefillItinerary?.id ?? editingExpense?.itineraryItemId ?? null,
          syncToMainWallet: !editingExpense && syncToMainWallet,
          mainAccountId: !editingExpense && syncToMainWallet ? mainAccountId || undefined : undefined,
          mainCategoryId:
            !editingExpense && syncToMainWallet ? mainCategoryId || undefined : undefined,
        },
        editingExpense?.id ?? null,
      );
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const perDaySpread = spreadDays > 1 && previewHomeAmount > 0 ? previewHomeAmount / spreadDays : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingExpense ? 'Edit Pengeluaran Travel' : 'Tambah Pengeluaran Travel'}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ios-glass-strong ui-fade-up w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-[30px] sm:rounded-[30px] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="ios-title text-lg sm:text-xl">
              {editingExpense
                ? 'Ubah Pengeluaran Travel'
                : prefillItinerary
                  ? 'Realisasikan Rencana Itinerary'
                  : 'Catat Pengeluaran Perjalanan'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {trip.coverEmoji} {trip.name} • Multi-kurs, sebar hari, kantong bayar &amp; split grup
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="ios-glass-pill rounded-full p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* AI Receipt Scan Quick Banner (Trabee Pocket + Finance Fleur OCR) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/25 bg-primary/5 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs">
            <Camera className="h-4 w-4 text-primary shrink-0" />
            <span className="font-medium text-[var(--text-primary)]">
              Punya struk lokal/luar negeri? Scan otomatis pakai AI!
            </span>
          </div>
          <div>
            <input
              ref={receiptInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleReceiptFileChange}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={scanningReceipt}
              onClick={() => receiptInputRef.current?.click()}
            >
              {scanningReceipt ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memindai...
                </>
              ) : (
                <>
                  <Camera className="h-3.5 w-3.5" />
                  Scan Struk
                </>
              )}
            </Button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Nama Pengeluaran / Merchant *
              </label>
              <input
                type="text"
                required
                placeholder="Mis. Ramen Ichiran / Hotel Shinjuku / Suica"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Tanggal *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {/* Category Grid */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Kategori Perjalanan
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TRAVEL_CATEGORY_LIST.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                    category === cat.id
                      ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
                      : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Currency + Custom Rate Lock (TravelSpend + Trabee Pocket) */}
          <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Mata Uang
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2.5 text-sm"
                >
                  {WORLD_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Nominal ({currency}) *
                </label>
                <CurrencyInput
                  required
                  currency={currency}
                  placeholder={`Nominal dalam ${currency}`}
                  value={amount}
                  onValueChange={(canonical) => setAmount(canonical)}
                  className="mt-1"
                />
              </div>
            </div>

            {currency.toUpperCase() !== trip.homeCurrency.toUpperCase() && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setIsCustomRate((prev) => !prev)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition-all ${
                      isCustomRate
                        ? 'bg-warning/20 text-warning border border-warning/40'
                        : 'ios-glass-pill text-[var(--text-secondary)]'
                    }`}
                  >
                    {isCustomRate ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    {isCustomRate ? 'Kurs Dikunci (Manual)' : 'Kurs Live Otomatis'}
                  </button>
                  {!isCustomRate && loadingRate && (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--text-secondary)]" />
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs tabular-nums">
                  <span className="text-[var(--text-secondary)]">1 {currency} =</span>
                  {isCustomRate ? (
                    <input
                      type="number"
                      step="any"
                      min="0.000001"
                      value={exchangeRate}
                      onChange={(e) => setExchangeRate(e.target.value)}
                      className="w-28 rounded-xl border border-border px-2.5 py-1 text-xs tabular-nums"
                    />
                  ) : (
                    <strong className="text-[var(--text-primary)]">
                      {formatExchangeRateNumber(Number(exchangeRate) || 1)}
                    </strong>
                  )}
                  <span className="text-[var(--text-secondary)]">{trip.homeCurrency}</span>
                </div>
              </div>
            )}

            {previewHomeAmount > 0 && (
              <div className="flex items-center justify-between text-xs font-semibold tabular-nums text-primary">
                <span>Nilai Konversi ({trip.homeCurrency}):</span>
                <span className="text-sm font-bold">
                  {formatCurrency(previewHomeAmount, trip.homeCurrency)}
                </span>
              </div>
            )}
          </div>

          {/* Payment Pocket (Trabee Pocket) + Multi-Day Spread (TravelSpend) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                <CreditCard className="h-3.5 w-3.5" />
                Kantong / Metode Pembayaran
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['CASH', 'CARD', 'EWALLET', 'TRANSFER'] as TravelPaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-all ${
                      paymentMethod === m
                        ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                        : 'ios-glass-pill text-[var(--text-secondary)]'
                    }`}
                  >
                    {TRAVEL_PAYMENT_METHOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                <CalendarRange className="h-3.5 w-3.5" />
                Sebar Biaya Lintas Hari (Multi-Day Spread)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={spreadDays}
                  onChange={(e) => setSpreadDays(Math.max(1, Math.min(60, Number(e.target.value) || 1)))}
                  className="w-20 rounded-2xl border border-border px-3 py-2 text-sm tabular-nums text-center"
                />
                <span className="text-xs text-[var(--text-secondary)]">
                  {spreadDays === 1
                    ? 'hari (1 hari penuh)'
                    : `hari → ${formatCurrency(perDaySpread, trip.homeCurrency)}/hari`}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Cocok untuk hotel 3–5 malam atau JR Pass agar grafik harian tidak melonjak.
              </p>
            </div>
          </div>

          {/* Country & Location Diary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Negara
              </label>
              <input
                type="text"
                list="trip-countries-list"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Mis. Jepang"
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
              />
              <datalist id="trip-countries-list">
                {trip.countries.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                <MapPin className="h-3.5 w-3.5" />
                Lokasi / Tempat (Travel Diary)
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Mis. Shibuya, Tokyo"
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          {/* Group Splitting & Subgroup Selection (Tricount + Splitwise) */}
          {trip.participants.length > 1 && (
            <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Users className="h-4 w-4 text-primary" />
                  <span>Patungan Grup &amp; Subgroup</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--text-secondary)]">Dibayar oleh:</span>
                  <select
                    value={paidByParticipantId}
                    onChange={(e) => setPaidByParticipantId(e.target.value)}
                    className="rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-semibold"
                  >
                    {trip.participants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['NONE', 'Pribadi'],
                    ['EQUAL', 'Bagi Rata'],
                    ['EXACT', 'Nominal'],
                    ['PERCENTAGE', 'Persen (%)'],
                    ['SHARES', 'Porsi'],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setSplitType(code)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                      splitType === code
                        ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                        : 'ios-glass-pill text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {splitType !== 'NONE' && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Centang peserta yang ikut dalam biaya ini (mendukung subgroup parsial):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {trip.participants.map((p) => {
                      const checked = selectedParticipantIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                            checked
                              ? 'border-primary/35 bg-primary/5'
                              : 'border-[var(--hairline)] opacity-60'
                          }`}
                        >
                          <label className="flex items-center gap-2 cursor-pointer font-semibold">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleParticipant(p.id)}
                              className="h-3.5 w-3.5 accent-[#2528D0]"
                            />
                            <span>{p.name}</span>
                          </label>
                          {checked && splitType === 'EQUAL' && previewHomeAmount > 0 && (
                            <span className="tabular-nums text-[11px] font-semibold text-primary">
                              {formatCurrency(
                                previewHomeAmount / selectedParticipantIds.length,
                                trip.homeCurrency,
                              )}
                            </span>
                          )}
                          {checked && splitType !== 'EQUAL' && (
                            <input
                              type="number"
                              min={0}
                              step="any"
                              placeholder={
                                splitType === 'PERCENTAGE'
                                  ? '%'
                                  : splitType === 'SHARES'
                                    ? '1'
                                    : currency
                              }
                              value={customSplitValues[p.id] ?? ''}
                              onChange={(e) =>
                                setCustomSplitValues((prev) => ({
                                  ...prev,
                                  [p.id]: e.target.value,
                                }))
                              }
                              className="w-24 rounded-lg border border-border px-2 py-1 text-right text-xs tabular-nums"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional Native Sync to Finance Fleur Main Wallet */}
          {!editingExpense && wallets.length > 0 && (
            <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3.5 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-bold">
                  <Wallet className="h-4 w-4 text-primary" />
                  Catat juga ke Transaksi &amp; Dompet Utama Finance Fleur
                </span>
                <input
                  type="checkbox"
                  checked={syncToMainWallet}
                  onChange={(e) => setSyncToMainWallet(e.target.checked)}
                  className="h-4 w-4 accent-[#2528D0]"
                />
              </label>
              {syncToMainWallet && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <select
                    value={mainAccountId}
                    onChange={(e) => setMainAccountId(e.target.value)}
                    className="rounded-xl border border-border bg-surface px-3 py-2 text-xs"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        Dompet: {w.name} ({w.currency})
                      </option>
                    ))}
                  </select>
                  <select
                    value={mainCategoryId}
                    onChange={(e) => setMainCategoryId(e.target.value)}
                    className="rounded-xl border border-border bg-surface px-3 py-2 text-xs"
                  >
                    {mainCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        Kategori: {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Catatan / Travel Diary
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Detail menu, kesan tempat, atau info struk..."
              className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" variant="indigo" disabled={saving}>
              {saving
                ? 'Menyimpan...'
                : editingExpense
                  ? 'Simpan Perubahan'
                  : 'Simpan Pengeluaran'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
