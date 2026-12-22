'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Check, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';
import { GoalsConcentricCard } from '@/components/finance/analytics-widgets';

interface GoalItem {
  id: string;
  name: string;
  targetAmount: string;
  currentAmount: string;
  currency: string;
  deadline: string | null;
  status: string;
  progressPercentage: number;
  suggestedMonthlyDeposit: string;
  monthsLeft: number;
}

interface EditGoalDraft {
  name: string;
  targetAmount: string;
  currentAmount: string;
  deadline: string;
  selectedMonths: number | null;
}

const DURATION_PRESETS = [1, 2, 3, 6, 12, 24] as const;

function addMonthsToTodayIso(months: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + months, now.getDate());
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getDaysUntil(deadlineIso: string | null): number {
  if (!deadlineIso) return 0;
  const targetMs = new Date(`${deadlineIso.slice(0, 10)}T23:59:59`).getTime();
  const diff = targetMs - Date.now();
  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

function computeFlexibleSuggestions(
  targetNum: number,
  currentNum: number,
  deadlineIso: string | null,
): {
  remaining: number;
  daysLeft: number;
  monthsLeft: number;
  perMonth: number;
  perWeek: number;
  perDay: number;
} | null {
  if (!deadlineIso || !Number.isFinite(targetNum) || targetNum <= 0) return null;
  const remaining = Math.max(0, targetNum - Math.max(0, currentNum || 0));
  if (remaining <= 0) return null;
  const daysLeft = getDaysUntil(deadlineIso);
  const rawMonths = daysLeft / 30.4375;
  const monthsLeft = rawMonths <= 1.1 ? 1 : Math.max(1, Math.round(rawMonths));
  const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));

  return {
    remaining,
    daysLeft,
    monthsLeft,
    perMonth: Math.ceil(remaining / monthsLeft),
    perWeek: Math.ceil(remaining / weeksLeft),
    perDay: Math.ceil(remaining / daysLeft),
  };
}

function replaceMonthsInTitle(title: string, months: number): string {
  if (/\b\d+\s*bulan\b/i.test(title)) {
    return title.replace(/\b\d+\s*bulan\b/i, `${months} Bulan`);
  }
  return title;
}

export default function GoalsPage() {
  const { toast, refreshTick, triggerRefresh, displayMoney } = useAppContext();
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [initialAmount, setInitialAmount] = useState('');
  const [selectedMonths, setSelectedMonths] = useState<number | null>(1);
  const [deadline, setDeadline] = useState(() => addMonthsToTodayIso(1));
  const [depositMap, setDepositMap] = useState<Record<string, string>>({});

  // Edit & delete states per goal card
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditGoalDraft>({
    name: '',
    targetAmount: '',
    currentAmount: '',
    deadline: '',
    selectedMonths: null,
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getGoals()
      .then((res) => setGoals(res as unknown as GoalItem[]))
      .catch(() => undefined);
  }, [refreshTick]);

  function handleSelectCreateMonths(months: number) {
    setSelectedMonths(months);
    setDeadline(addMonthsToTodayIso(months));
    if (name.trim()) {
      setName((prev) => replaceMonthsInTitle(prev, months));
    }
  }

  async function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.createGoal({
        name,
        targetAmount,
        currentAmount: initialAmount.trim() ? initialAmount.trim() : '0',
        currency: 'IDR',
        deadline: deadline ? new Date(`${deadline}T00:00:00Z`) : null,
        icon: 'target',
        color: '#2528D0',
      });
      toast('Target tabungan dibuat!', 'success');
      setName('');
      setTargetAmount('');
      setInitialAmount('');
      setSelectedMonths(1);
      setDeadline(addMonthsToTodayIso(1));
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membuat target', 'error');
    }
  }

  function startEdit(goal: GoalItem) {
    setConfirmDeleteId(null);
    setEditingId(goal.id);
    const matchedPreset = DURATION_PRESETS.find((m) => m === goal.monthsLeft) ?? null;
    setEditDraft({
      name: goal.name,
      targetAmount: String(Math.round(Number(goal.targetAmount || 0))),
      currentAmount: String(Math.round(Number(goal.currentAmount || 0))),
      deadline: goal.deadline ? goal.deadline.slice(0, 10) : '',
      selectedMonths: matchedPreset,
    });
  }

  function handleSelectEditMonths(months: number) {
    setEditDraft((prev) => ({
      ...prev,
      selectedMonths: months,
      deadline: addMonthsToTodayIso(months),
      name: replaceMonthsInTitle(prev.name, months),
    }));
  }

  function cancelEdit() {
    setEditingId(null);
  }

  async function handleSaveEdit(e: React.FormEvent, goalId: string) {
    e.preventDefault();
    const cleanedName = editDraft.name.trim();
    const numTarget = Number(editDraft.targetAmount);
    const numCurrent = Number(editDraft.currentAmount || 0);

    if (!cleanedName) {
      toast('Nama target tidak boleh kosong', 'error');
      return;
    }
    if (!Number.isFinite(numTarget) || numTarget <= 0) {
      toast('Nominal target harus lebih besar dari 0', 'error');
      return;
    }
    if (!Number.isFinite(numCurrent) || numCurrent < 0) {
      toast('Tabungan terkumpul tidak boleh negatif', 'error');
      return;
    }

    setSavingEdit(true);
    try {
      await apiClient.updateGoal(goalId, {
        name: cleanedName,
        targetAmount: String(numTarget),
        currentAmount: String(numCurrent),
        deadline: editDraft.deadline ? new Date(`${editDraft.deadline}T00:00:00Z`) : null,
      });
      toast('Target tabungan berhasil diperbarui!', 'success');
      setEditingId(null);
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memperbarui target', 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteGoal(goalId: string) {
    setDeletingId(goalId);
    try {
      await apiClient.deleteGoal(goalId);
      toast('Target tabungan dihapus.', 'success');
      setConfirmDeleteId(null);
      if (editingId === goalId) setEditingId(null);
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus target', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeposit(goalId: string) {
    const amt = depositMap[goalId];
    if (!amt) return;
    try {
      await apiClient.addGoalContribution(goalId, { amount: amt, date: new Date() });
      toast('Setoran tabungan berhasil dicatat!', 'success');
      setDepositMap((prev) => ({ ...prev, [goalId]: '' }));
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mencatat setoran', 'error');
    }
  }

  const createPreview = computeFlexibleSuggestions(
    Number(targetAmount || 0),
    Number(initialAmount || 0),
    deadline || null,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="ios-title text-2xl sm:text-3xl">Target Saya</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Pantau progres dana darurat, liburan, atau impian Anda secara fleksibel mulai dari 1 bulan
          hingga jangka panjang
        </p>
      </div>

      {/* Main 2-Column Layout: Left = Progress + Goal Cards, Right = Planner */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-5">
          <GoalsConcentricCard goals={goals} currency={goals[0]?.currency ?? 'IDR'} />

          {/* Individual Goal Cards */}
          {goals.length === 0 ? (
            <EmptyState
              title="Belum ada target tabungan"
              description="Buat target pertama Anda pada formulir di samping — mulai dari durasi 1 bulan hingga jangka panjang."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {goals.map((g) => {
            const isEditing = editingId === g.id;
            const isConfirmDelete = confirmDeleteId === g.id;
            const cardBreakdown = computeFlexibleSuggestions(
              Number(g.targetAmount || 0),
              Number(g.currentAmount || 0),
              g.deadline,
            );
            const editPreview = isEditing
              ? computeFlexibleSuggestions(
                  Number(editDraft.targetAmount || 0),
                  Number(editDraft.currentAmount || 0),
                  editDraft.deadline || null,
                )
              : null;

            return (
              <Card key={g.id} className="space-y-3">
                {isEditing ? (
                  <form onSubmit={(e) => handleSaveEdit(e, g.id)} className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">
                        Ubah Target Tabungan
                      </span>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        aria-label="Batal ubah target"
                        className="ios-glass-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Nama Target
                      </label>
                      <input
                        type="text"
                        required
                        value={editDraft.name}
                        onChange={(e) => setEditDraft((prev) => ({ ...prev, name: e.target.value }))}
                        className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                          Nominal Target ({g.currency})
                        </label>
                        <CurrencyInput
                          required
                          currency={g.currency}
                          value={editDraft.targetAmount}
                          onValueChange={(canonical) =>
                            setEditDraft((prev) => ({ ...prev, targetAmount: canonical }))
                          }
                          className="mt-1"
                          inputClassName="py-2"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                          Terkumpul Saat Ini ({g.currency})
                        </label>
                        <CurrencyInput
                          required
                          currency={g.currency}
                          value={editDraft.currentAmount}
                          onValueChange={(canonical) =>
                            setEditDraft((prev) => ({ ...prev, currentAmount: canonical }))
                          }
                          className="mt-1"
                          inputClassName="py-2"
                        />
                      </div>
                    </div>

                    {/* Flexible Duration Selector inside Edit Form */}
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                        Ubah Durasi Cepat (Fleksibel 1–24 Bulan)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {DURATION_PRESETS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleSelectEditMonths(m)}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                              editDraft.selectedMonths === m
                                ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                                : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {m} Bulan
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Tanggal Tenggat Target
                      </label>
                      <input
                        type="date"
                        value={editDraft.deadline}
                        onChange={(e) =>
                          setEditDraft((prev) => ({
                            ...prev,
                            deadline: e.target.value,
                            selectedMonths: null,
                          }))
                        }
                        className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm"
                      />
                    </div>

                    {editPreview && (
                      <div className="rounded-2xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs tabular-nums">
                        <span className="text-[var(--text-secondary)]">Saran setoran baru: </span>
                        {editPreview.monthsLeft <= 1 ? (
                          <strong className="text-primary">
                            {formatCurrency(editPreview.perDay, g.currency)}/hari •{' '}
                            {formatCurrency(editPreview.perWeek, g.currency)}/minggu
                          </strong>
                        ) : (
                          <strong className="text-primary">
                            {formatCurrency(editPreview.perMonth, g.currency)}/bulan
                          </strong>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button type="button" variant="secondary" size="sm" onClick={cancelEdit}>
                        Batal
                      </Button>
                      <Button type="submit" size="sm" disabled={savingEdit}>
                        <Check className="h-3.5 w-3.5" />
                        {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-base sm:text-lg font-bold tracking-tight">
                          {g.name}
                        </h3>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                          {displayMoney(g.currentAmount, g.currency)}{' '}
                          <span className="font-normal text-[var(--text-secondary)]">
                            / {displayMoney(g.targetAmount, g.currency)}
                          </span>
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="inline-flex items-center rounded-full bg-income px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                          {g.progressPercentage}%
                        </span>
                        <button
                          type="button"
                          onClick={() => startEdit(g)}
                          title="Ubah target tabungan"
                          aria-label={`Ubah target ${g.name}`}
                          className="ios-glass-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-primary transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(isConfirmDelete ? null : g.id)}
                          title="Hapus target"
                          aria-label={`Hapus target ${g.name}`}
                          className="ios-glass-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-expense transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isConfirmDelete && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-expense/30 bg-expense/10 px-3.5 py-2.5 text-xs">
                        <span className="font-medium text-expense">
                          Hapus target &ldquo;{g.name}&rdquo;?
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Batal
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={deletingId === g.id}
                            onClick={() => handleDeleteGoal(g.id)}
                          >
                            {deletingId === g.id ? 'Menghapus...' : 'Hapus'}
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="ios-gauge-track h-2.5 w-full">
                      <div
                        className="ios-gauge-fill bg-gradient-to-r from-[#0A0F4D] via-[#2528D0] to-[#7C3AED]"
                        style={{ width: `${Math.min(100, g.progressPercentage)}%` }}
                      />
                    </div>

                    {cardBreakdown ? (
                      <div className="space-y-1 text-xs text-[var(--text-secondary)]">
                        <p>
                          Tenggat {g.deadline?.slice(0, 10)} (
                          {cardBreakdown.monthsLeft <= 1
                            ? `1 bulan • ${cardBreakdown.daysLeft} hari lagi`
                            : `${cardBreakdown.monthsLeft} bulan lagi`}
                          )
                        </p>
                        <p className="tabular-nums">
                          Saran setoran:{' '}
                          {cardBreakdown.monthsLeft <= 1 ? (
                            <strong className="text-[var(--text-primary)]">
                              {formatCurrency(cardBreakdown.perWeek, g.currency)}/minggu •{' '}
                              {formatCurrency(cardBreakdown.perDay, g.currency)}/hari
                            </strong>
                          ) : (
                            <strong className="text-[var(--text-primary)]">
                              {formatCurrency(cardBreakdown.perMonth, g.currency)}/bulan
                            </strong>
                          )}
                        </p>
                      </div>
                    ) : g.deadline ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Tenggat {g.deadline.slice(0, 10)} • Target tercapai!
                      </p>
                    ) : null}

                    <div className="pt-1 flex gap-2">
                      <CurrencyInput
                        currency={g.currency}
                        placeholder="Tambah setoran"
                        value={depositMap[g.id] ?? ''}
                        onValueChange={(canonical) =>
                          setDepositMap((prev) => ({ ...prev, [g.id]: canonical }))
                        }
                        className="flex-1"
                        inputClassName="py-2"
                      />
                      <Button size="sm" onClick={() => handleDeposit(g.id)}>
                        Setor
                      </Button>
                    </div>
                  </>
                )}
              </Card>
            );
          })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 lg:sticky lg:top-6">
          <Card className="flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="ios-title text-lg">Rencanakan Target Baru</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Pilih durasi fleksibel (mulai 1 bulan) atau tenggat kustom — Finance Fleur
                    menghitung saran setoran otomatis.
                  </p>
                </div>
                <span className="ios-glass-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary">
                  <Target className="h-4 w-4" />
                </span>
              </div>

              <form onSubmit={handleCreateGoal} className="mt-4 space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Nama target (mis. Dana Darurat 1 Bulan, Laptop Baru)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <CurrencyInput
                    required
                    currency="IDR"
                    placeholder="Nominal target"
                    value={targetAmount}
                    onValueChange={(canonical) => setTargetAmount(canonical)}
                  />
                  <CurrencyInput
                    currency="IDR"
                    placeholder="Saldo awal (opsional)"
                    value={initialAmount}
                    onValueChange={(canonical) => setInitialAmount(canonical)}
                  />
                </div>

                {/* Flexible Duration Presets (1 Bulan .. 24 Bulan) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Durasi Target Fleksibel
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                      <Calendar className="h-3 w-3" />
                      {deadline || 'Tanpa tenggat'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleSelectCreateMonths(m)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all ${
                          selectedMonths === m
                            ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
                            : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {m} Bulan
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Atau Pilih Tanggal Tenggat Kustom
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => {
                      setDeadline(e.target.value);
                      setSelectedMonths(null);
                    }}
                    className="w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
                  />
                </div>

                {createPreview && (
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs tabular-nums">
                    <span className="text-[var(--text-secondary)]">Estimasi setoran ideal: </span>
                    {createPreview.monthsLeft <= 1 ? (
                      <strong className="text-primary">
                        {formatCurrency(createPreview.perDay, 'IDR')}/hari •{' '}
                        {formatCurrency(createPreview.perWeek, 'IDR')}/minggu
                      </strong>
                    ) : (
                      <strong className="text-primary">
                        {formatCurrency(createPreview.perMonth, 'IDR')}/bulan (≈{' '}
                        {formatCurrency(createPreview.perWeek, 'IDR')}/minggu)
                      </strong>
                    )}
                  </div>
                )}

                <Button type="submit" className="w-full" size="lg">
                  <Plus className="h-4 w-4" />
                  Tambah Target
                </Button>
              </form>
            </div>

            <div className="mt-4 border-t border-[var(--hairline)] pt-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Alokasikan dana dari rekening atau e-wallet Anda</span>
              <Link href="/wallets" className="font-semibold text-primary hover:underline">
                Kelola Dompet →
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
