'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Target } from 'lucide-react';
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

export default function GoalsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [depositMap, setDepositMap] = useState<Record<string, string>>({});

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
        currentAmount: '0',
        currency: 'IDR',
        deadline: deadline ? new Date(`${deadline}T00:00:00Z`) : null,
        icon: 'target',
        color: '#2528D0',
      });
      toast('Target tabungan dibuat!', 'success');
      setName('');
      setTargetAmount('');
      setDeadline('');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membuat target', 'error');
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

      {/* Top Row: Concentric Radial Goals Progress + AI Planner Card (Reference My Goals layout) */}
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
                    Tetapkan nominal & tenggat, FinTrack menghitung setoran bulanan ideal Anda.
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
          {goals.map((g) => (
            <Card key={g.id}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base sm:text-lg font-bold tracking-tight">{g.name}</h3>
                <span className="inline-flex items-center rounded-full bg-income px-2.5 py-0.5 text-xs font-bold text-white">
                  {g.progressPercentage}%
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {formatCurrency(g.currentAmount, g.currency)}{' '}
                <span className="font-normal text-[var(--text-secondary)]">
                  / {formatCurrency(g.targetAmount, g.currency)}
                </span>
              </p>
              <div className="ios-gauge-track mt-3 h-2.5 w-full">
                <div
                  className="ios-gauge-fill bg-gradient-to-r from-[#0A0F4D] via-[#2528D0] to-[#7C3AED]"
                  style={{ width: `${Math.min(100, g.progressPercentage)}%` }}
                />
              </div>
              {g.monthsLeft > 0 && (
                <p className="mt-2.5 text-xs text-[var(--text-secondary)]">
                  Tenggat {g.deadline?.slice(0, 10)} ({g.monthsLeft} bulan lagi) • Saran setoran:{' '}
                  <strong className="tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(g.suggestedMonthlyDeposit, g.currency)}/bulan
                  </strong>
                </p>
              )}
              <div className="mt-4 flex gap-2">
                <input
                  type="number"
                  min="1"
                  placeholder="Tambah setoran (IDR)"
                  value={depositMap[g.id] ?? ''}
                  onChange={(e) => setDepositMap((prev) => ({ ...prev, [g.id]: e.target.value }))}
                  className="flex-1 rounded-2xl border border-border px-3.5 py-2 text-sm tabular-nums"
                />
                <Button size="sm" onClick={() => handleDeposit(g.id)}>
                  Setor
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
