'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';
import {
  computeDefaultEndDate,
  encodeSubscriptionNote,
  parseSubscriptionBill,
  POPULAR_SUBSCRIPTIONS,
  SUBSCRIPTION_CATEGORIES,
  SubscriptionBrandIcon,
  type ParsedSubscription,
  type RawBillItem,
  type SubscriptionCategory,
  type SubscriptionCycle,
  type SubscriptionPreset,
} from '@/lib/subscriptions-catalog';
import { SubscriptionVisualizer } from '@/components/subscriptions/subscription-visualizer';

interface AccountOption {
  id: string;
  name: string;
  currency: string;
}

const COLOR_SWATCHES = [
  '#2528D0',
  '#0B0D14',
  '#E50914',
  '#1DB954',
  '#0080FF',
  '#7D2AE8',
  '#10A37F',
  '#F24E1E',
  '#F59E0B',
  '#0EA5E9',
] as const;

const CYCLE_LABELS: Record<SubscriptionCycle, string> = {
  MONTHLY: 'Bulanan',
  YEARLY: 'Tahunan',
  WEEKLY: 'Mingguan',
  CUSTOM: 'Custom Tanggal',
};

function formatDateId(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${dateStr}T00:00:00Z`));
  } catch {
    return dateStr;
  }
}

export default function SubscriptionsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const formRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [subscriptions, setSubscriptions] = useState<ParsedSubscription[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);

  // Preset picker state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerCat, setPickerCat] = useState<SubscriptionCategory | 'ALL'>('ALL');

  // Form state (supports Add & Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [appId, setAppId] = useState<string>('custom');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<SubscriptionCycle>('MONTHLY');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(() => computeDefaultEndDate(todayIso, 'MONTHLY'));
  const [endDateManual, setEndDateManual] = useState(false);
  const [category, setCategory] = useState<SubscriptionCategory>('AI & Produktivitas');
  const [color, setColor] = useState<string>('#2528D0');
  const [domain, setDomain] = useState<string>('');
  const [plan, setPlan] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiClient.getBills().catch(() => []),
      apiClient.getAccounts().catch(() => ({ accounts: [] })),
    ]).then(([billsRes, accRes]) => {
      const rawBills = billsRes as unknown as RawBillItem[];
      const parsed = rawBills
        .map(parseSubscriptionBill)
        .filter((item): item is ParsedSubscription => item !== null)
        .sort((a, b) => a.daysLeft - b.daysLeft);
      setSubscriptions(parsed);

      const accList = accRes.accounts as unknown as AccountOption[];
      setAccounts(accList);
    });
  }, [refreshTick]);

  // Close preset dropdown on outside click
  useEffect(() => {
    if (!pickerOpen) return;
    function onDocClick(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [pickerOpen]);

  const filteredPresets = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return POPULAR_SUBSCRIPTIONS.filter((p) => {
      if (pickerCat !== 'ALL' && p.category !== pickerCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.domain?.toLowerCase().includes(q) ?? false) ||
        p.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [pickerQuery, pickerCat]);

  function handleSelectPreset(preset: SubscriptionPreset) {
    setAppId(preset.id);
    setName(preset.name);
    setCategory(preset.category);
    setColor(preset.color);
    setDomain(preset.domain ?? '');
    if (preset.suggestedPriceIdr && (!amount || !editingId)) {
      setAmount(String(preset.suggestedPriceIdr));
    }
    setPickerOpen(false);
    setPickerQuery('');
  }

  function handleStartDateChange(nextStart: string) {
    setStartDate(nextStart);
    if (!endDateManual && cycle !== 'CUSTOM') {
      setEndDate(computeDefaultEndDate(nextStart, cycle));
    }
  }

  function handleCycleChange(nextCycle: SubscriptionCycle) {
    setCycle(nextCycle);
    if (nextCycle !== 'CUSTOM') {
      setEndDateManual(false);
      setEndDate(computeDefaultEndDate(startDate, nextCycle));
    }
  }

  function resetForm() {
    setEditingId(null);
    setAppId('custom');
    setName('');
    setAmount('');
    setCycle('MONTHLY');
    setStartDate(todayIso);
    setEndDate(computeDefaultEndDate(todayIso, 'MONTHLY'));
    setEndDateManual(false);
    setCategory('AI & Produktivitas');
    setColor('#2528D0');
    setDomain('');
    setPlan('');
    setAccountId('');
  }

  function handleEdit(sub: ParsedSubscription) {
    setEditingId(sub.id);
    setAppId(sub.appId);
    setName(sub.name);
    setAmount(String(sub.amount));
    setCycle(sub.cycle);
    setStartDate(sub.startDate);
    setEndDate(sub.endDate);
    setEndDateManual(true);
    setCategory(sub.category);
    setColor(sub.color);
    setDomain(sub.domain ?? '');
    setPlan(sub.plan ?? '');
    setAccountId(sub.accountId ?? '');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !amount || Number(amount) <= 0) {
      toast('Nama aplikasi/software dan biaya langganan wajib diisi', 'error');
      return;
    }
    if (endDate < startDate) {
      toast('Tanggal habis tidak boleh lebih awal dari tanggal subscribe', 'error');
      return;
    }

    setSaving(true);
    const notePayload = encodeSubscriptionNote({
      appId,
      startDate,
      endDate,
      cycle,
      color,
      domain: domain.trim() || undefined,
      category,
      plan: plan.trim() || undefined,
    });

    const billFrequency =
      cycle === 'YEARLY' ? 'YEARLY' : cycle === 'WEEKLY' ? 'WEEKLY' : 'MONTHLY';

    try {
      if (editingId) {
        await apiClient.updateBill(editingId, {
          name: name.trim(),
          amount,
          currency: 'IDR',
          dueDate: new Date(`${endDate}T00:00:00Z`),
          accountId: accountId || null,
          isRecurring: cycle !== 'CUSTOM',
          frequency: cycle === 'CUSTOM' ? undefined : billFrequency,
          reminderDaysBefore: 3,
          note: notePayload,
        });
        toast(`Langganan "${name.trim()}" diperbarui`, 'success');
      } else {
        await apiClient.createBill({
          name: name.trim(),
          amount,
          currency: 'IDR',
          dueDate: new Date(`${endDate}T00:00:00Z`),
          accountId: accountId || undefined,
          isRecurring: cycle !== 'CUSTOM',
          frequency: cycle === 'CUSTOM' ? undefined : billFrequency,
          reminderDaysBefore: 3,
          note: notePayload,
        });
        toast(`Langganan "${name.trim()}" berhasil ditambahkan`, 'success');
      }
      resetForm();
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan langganan', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleRenew(sub: ParsedSubscription) {
    const nextStart = sub.endDate;
    const nextEnd = computeDefaultEndDate(nextStart, sub.cycle);
    const notePayload = encodeSubscriptionNote({
      appId: sub.appId,
      startDate: nextStart,
      endDate: nextEnd,
      cycle: sub.cycle,
      color: sub.color,
      domain: sub.domain,
      category: sub.category,
      plan: sub.plan,
    });

    try {
      await apiClient.updateBill(sub.id, {
        dueDate: new Date(`${nextEnd}T00:00:00Z`),
        note: notePayload,
      });
      toast(
        `"${sub.name}" diperpanjang hingga ${formatDateId(nextEnd)}`,
        'success',
      );
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memperpanjang langganan', 'error');
    }
  }

  async function handleDelete(sub: ParsedSubscription) {
    try {
      await apiClient.deleteBill(sub.id);
      setSubscriptions((prev) => prev.filter((item) => item.id !== sub.id));
      setConfirmDeleteId(null);
      if (editingId === sub.id) resetForm();
      toast(`Langganan "${sub.name}" dihapus`, 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus langganan', 'error');
    }
  }

  const expiringSoonCount = subscriptions.filter((s) => s.daysLeft <= 7).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="ios-title text-2xl sm:text-3xl">Langganan Aplikasi &amp; Software</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Visualisasi semua subscription Anda beserta pantauan tanggal mulai subscribe &amp; tanggal habisnya
          </p>
        </div>
        <div className="flex items-center gap-2">
          {expiringSoonCount > 0 && (
            <span className="rounded-full border border-warning/40 bg-warning/15 px-3 py-1 text-xs font-bold text-warning">
              {expiringSoonCount} segera habis
            </span>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Subscription
          </Button>
        </div>
      </div>

      {/* Interactive Visualizer: Grid | Swarm | Bubbles */}
      <SubscriptionVisualizer
        subscriptions={subscriptions}
        currency="IDR"
        onRenew={handleRenew}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      {/* Two-Column Content: Add/Edit Subscription Form + Active Subscriptions Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Form Card */}
        <div ref={formRef} className="lg:col-span-5">
          <Card className="relative z-20 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="ios-title text-base">
                {editingId ? 'Edit Langganan' : 'Tambah Langganan Baru'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            {/* Searchable Preset App / Software Selector */}
            <div ref={pickerRef} className="relative">
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Pilih Aplikasi / Software Populer (atau ketik manual di bawah)
              </label>
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--input-bg)] px-3.5 py-2.5 text-left text-sm transition-all hover:border-primary/45"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {name ? (
                    <>
                      <SubscriptionBrandIcon
                        appId={appId}
                        name={name}
                        color={color}
                        domain={domain}
                        size="sm"
                      />
                      <span className="truncate font-semibold">{name}</span>
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4 text-[var(--text-secondary)]" />
                      <span className="truncate text-[var(--text-secondary)]">
                        Pilih Netflix, Spotify, Cursor, Canva, Vercel, dll...
                      </span>
                    </>
                  )}
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
                    pickerOpen ? 'rotate-180 text-primary' : ''
                  }`}
                />
              </button>

              {pickerOpen && (
                <div className="ios-glass-strong absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-2xl shadow-2xl">
                  <div className="border-b border-[var(--hairline)] p-2.5 space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                      <input
                        type="text"
                        autoFocus
                        value={pickerQuery}
                        onChange={(e) => setPickerQuery(e.target.value)}
                        placeholder="Cari aplikasi atau software..."
                        className="w-full rounded-xl border border-border py-1.5 pl-8 pr-7 text-xs"
                      />
                      {pickerQuery && (
                        <button
                          type="button"
                          onClick={() => setPickerQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setPickerCat('ALL')}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          pickerCat === 'ALL'
                            ? 'bg-primary text-white'
                            : 'bg-surface-muted text-[var(--text-secondary)]'
                        }`}
                      >
                        Semua
                      </button>
                      {SUBSCRIPTION_CATEGORIES.filter((c) => c !== 'Lainnya').map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setPickerCat(cat)}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            pickerCat === cat
                              ? 'bg-primary text-white'
                              : 'bg-surface-muted text-[var(--text-secondary)]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
                    {filteredPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-surface-muted transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SubscriptionBrandIcon
                            appId={preset.id}
                            name={preset.name}
                            color={preset.color}
                            domain={preset.domain}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[var(--text-primary)]">
                              {preset.name}
                            </p>
                            <p className="truncate text-[10px] text-[var(--text-secondary)]">
                              {preset.category}
                            </p>
                          </div>
                        </div>
                        {preset.suggestedPriceIdr && (
                          <span className="shrink-0 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                            ~{formatCurrency(preset.suggestedPriceIdr, 'IDR')}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Nama Aplikasi / Software
                </label>
                <input
                  type="text"
                  required
                  placeholder="Mis. Netflix, Cursor, Digital Ocean, aplikasi lainnya"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (
                      appId !== 'custom' &&
                      !POPULAR_SUBSCRIPTIONS.some(
                        (p) => p.id === appId && p.name === e.target.value,
                      )
                    ) {
                      setAppId('custom');
                    }
                  }}
                  className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Biaya (IDR)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="120000"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Siklus
                  </label>
                  <select
                    value={cycle}
                    onChange={(e) => handleCycleChange(e.target.value as SubscriptionCycle)}
                    className="w-full rounded-2xl border border-border px-3 py-2.5 text-sm"
                  >
                    <option value="MONTHLY">Bulanan</option>
                    <option value="YEARLY">Tahunan</option>
                    <option value="WEEKLY">Mingguan</option>
                    <option value="CUSTOM">Custom Tanggal</option>
                  </select>
                </div>
              </div>

              {/* Start Date & Expiry Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Tanggal Subscribe
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Tanggal Habis
                  </label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setEndDateManual(true);
                    }}
                    className="w-full rounded-2xl border border-border px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SubscriptionCategory)}
                    className="w-full rounded-2xl border border-border px-3 py-2.5 text-sm"
                  >
                    {SUBSCRIPTION_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Dompet Pembayaran
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3 py-2.5 text-sm"
                  >
                    <option value="">Tanpa dompet khusus</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Paket (opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Mis. Pro, Family"
                    value={plan}
                    onChange={(e) => setPlan(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Domain Ikon (opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Mis. notion.so"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Color Accent Swatches */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Warna Bubble
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setColor(hex)}
                      aria-label={`Pilih warna ${hex}`}
                      style={{ backgroundColor: hex }}
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-white transition-transform ${
                        color.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 ring-2 ring-primary ring-offset-2'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {color.toLowerCase() === hex.toLowerCase() && (
                        <Check className="h-3 w-3" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <Button type="submit" disabled={saving} className="w-full" size="lg">
                <Plus className="h-4 w-4" />
                {saving
                  ? 'Menyimpan...'
                  : editingId
                    ? 'Simpan Perubahan Langganan'
                    : 'Simpan Langganan'}
              </Button>
            </form>
          </Card>
        </div>

        {/* Active Subscriptions Date Tracker List */}
        <div className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="ios-title text-base">
              Jadwal Subscribe &amp; Tanggal Habis ({subscriptions.length})
            </h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Diurutkan dari yang paling dekat habis
            </span>
          </div>

          {subscriptions.length === 0 ? (
            <Card className="py-10 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Belum ada jadwal subscription tercatat
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Isi formulir di samping untuk mulai memantau tanggal mulai dan tanggal berakhirnya
                setiap aplikasi atau software Anda.
              </p>
            </Card>
          ) : (
            subscriptions.map((sub) => {
              const isConfirmingDelete = confirmDeleteId === sub.id;
              return (
                <Card key={sub.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <SubscriptionBrandIcon
                        appId={sub.appId}
                        name={sub.name}
                        color={sub.color}
                        domain={sub.domain}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-base font-bold text-[var(--text-primary)]">
                            {sub.name}
                          </h3>
                          {sub.plan && (
                            <span className="ios-glass-pill rounded-full px-2 py-0.5 text-[10px] font-semibold">
                              {sub.plan}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {sub.category}
                          {sub.accountName ? ` • Dibayar via ${sub.accountName}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-base sm:text-lg font-bold tabular-nums text-[var(--text-primary)]">
                        {formatCurrency(sub.amount, sub.currency)}
                      </p>
                      <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {CYCLE_LABELS[sub.cycle]}
                      </p>
                    </div>
                  </div>

                  {/* Start Date -> Expiry Date & Progress Gauge */}
                  <div className="ios-glass-pill rounded-2xl p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <Calendar className="h-3.5 w-3.5 text-primary" />
                        Mulai: <strong className="text-[var(--text-primary)]">{formatDateId(sub.startDate)}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                        Habis: <strong className="text-[var(--text-primary)]">{formatDateId(sub.endDate)}</strong>
                      </span>
                    </div>

                    <div className="ios-gauge-track h-2 w-full">
                      <div
                        className="ios-gauge-fill"
                        style={{
                          width: `${sub.elapsedPct}%`,
                          backgroundColor:
                            sub.expiryStatus === 'EXPIRED'
                              ? '#EF4444'
                              : sub.expiryStatus === 'EXPIRING_SOON'
                                ? '#F59E0B'
                                : sub.color,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          sub.expiryStatus === 'EXPIRED'
                            ? 'bg-expense text-white'
                            : sub.expiryStatus === 'EXPIRING_SOON'
                              ? 'bg-warning text-[#0B0D14]'
                              : 'bg-income/15 text-income'
                        }`}
                      >
                        {sub.daysLeft < 0
                          ? `Sudah habis (${Math.abs(sub.daysLeft)} hari lalu)`
                          : sub.daysLeft === 0
                            ? 'Habis hari ini!'
                            : sub.expiryStatus === 'EXPIRING_SOON'
                              ? `Segera habis • Sisa ${sub.daysLeft} hari`
                              : `Aktif • Sisa ${sub.daysLeft} hari`}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRenew(sub)}
                          className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary hover:text-white transition-colors"
                        >
                          <RotateCw className="h-3 w-3" /> Perpanjang
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(sub)}
                          className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-primary/15"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId((prev) => (prev === sub.id ? null : sub.id))
                          }
                          aria-label={`Hapus ${sub.name}`}
                          className="inline-flex items-center gap-1 rounded-full bg-expense/10 px-2.5 py-1 text-[11px] font-semibold text-expense hover:bg-expense hover:text-white transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isConfirmingDelete && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-expense/35 bg-expense/10 px-3 py-2 text-xs">
                      <span>
                        Hapus langganan <strong>{sub.name}</strong>?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-full px-2.5 py-1 font-semibold text-[var(--text-secondary)]"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(sub)}
                          className="rounded-full bg-expense px-3 py-1 font-semibold text-white"
                        >
                          Ya, Hapus
                        </button>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
