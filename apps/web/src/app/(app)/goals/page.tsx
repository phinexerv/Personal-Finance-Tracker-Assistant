'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';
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
}

export default function GoalsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [initialAmount, setInitialAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [depositMap, setDepositMap] = useState<Record<string, string>>({});

  // Edit & delete states per goal card
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditGoalDraft>({
    name: '',
    targetAmount: '',
    currentAmount: '',
    deadline: '',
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
      setDeadline('');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membuat target', 'error');
    }
  }

  function startEdit(goal: GoalItem) {
    setConfirmDeleteId(null);
    setEditingId(goal.id);
    setEditDraft({
      name: goal.name,
      targetAmount: String(Math.round(Number(goal.targetAmount || 0))),
      currentAmount: String(Math.round(Number(goal.currentAmount || 0))),
      deadline: goal.deadline ? goal.deadline.slice(0, 10) : '',
    });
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="ios-title text-2xl sm:text-3xl">Target Saya</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Pantau progres dana darurat, liburan, atau impian Anda dengan saran setoran otomatis
        </p>
      </div>

      {/* Top Row: Concentric Radial Goals Progress + Planner Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <GoalsConcentricCard goals={goals} currency={goals[0]?.currency ?? 'IDR'} />
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between gap-5">
          <Card className="flex flex-col justify-between h-full">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="ios-title text-lg">Rencanakan Target Baru</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Tetapkan nominal &amp; tenggat, Finance Fleur menghitung setoran bulanan ideal
                    Anda.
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
                  placeholder="Nama target (mis. Dana Darurat, Laptop Baru)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="Nominal target (IDR)"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm tabular-nums"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Saldo awal (opsional)"
                    value={initialAmount}
                    onChange={(e) => setInitialAmount(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Tenggat Target (opsional)
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
                  />
                </div>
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

      {/* Individual Goal Cards */}
      {goals.length === 0 ? (
        <EmptyState
          title="Belum ada target tabungan"
          description="Buat target pertama Anda pada formulir di atas untuk mulai melacak progres."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {goals.map((g) => {
            const isEditing = editingId === g.id;
            const isConfirmDelete = confirmDeleteId === g.id;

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
                          Nominal Target (IDR)
                        </label>
                        <input
                          type="number"
                          required
                          min="1"
                          value={editDraft.targetAmount}
                          onChange={(e) =>
                            setEditDraft((prev) => ({ ...prev, targetAmount: e.target.value }))
                          }
                          className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                          Terkumpul Saat Ini (IDR)
                        </label>
                        <input
                          type="number"
                          required
                          min="0"
                          value={editDraft.currentAmount}
                          onChange={(e) =>
                            setEditDraft((prev) => ({ ...prev, currentAmount: e.target.value }))
                          }
                          className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Tenggat Target
                      </label>
                      <input
                        type="date"
                        value={editDraft.deadline}
                        onChange={(e) =>
                          setEditDraft((prev) => ({ ...prev, deadline: e.target.value }))
                        }
                        className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm"
                      />
                    </div>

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
                          {formatCurrency(g.currentAmount, g.currency)}{' '}
                          <span className="font-normal text-[var(--text-secondary)]">
                            / {formatCurrency(g.targetAmount, g.currency)}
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

                    {g.monthsLeft > 0 ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Tenggat {g.deadline?.slice(0, 10)} ({g.monthsLeft} bulan lagi) • Saran
                        setoran:{' '}
                        <strong className="tabular-nums text-[var(--text-primary)]">
                          {formatCurrency(g.suggestedMonthlyDeposit, g.currency)}/bulan
                        </strong>
                      </p>
                    ) : g.deadline ? (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Tenggat {g.deadline.slice(0, 10)}
                      </p>
                    ) : null}

                    <div className="pt-1 flex gap-2">
                      <input
                        type="number"
                        min="1"
                        placeholder="Tambah setoran (IDR)"
                        value={depositMap[g.id] ?? ''}
                        onChange={(e) =>
                          setDepositMap((prev) => ({ ...prev, [g.id]: e.target.value }))
                        }
                        className="flex-1 rounded-2xl border border-border px-3.5 py-2 text-sm tabular-nums"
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
  );
}
