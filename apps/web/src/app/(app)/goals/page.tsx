'use client';

import React, { useEffect, useState } from 'react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';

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
        color: '#0F766E',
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
        <h1 className="text-2xl font-bold">Target Tabungan (Goals)</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Rencanakan dana darurat, liburan, atau DP rumah dengan saran setoran bulanan otomatis
        </p>
      </div>

      <Card>
        <h2 className="text-base font-semibold">Buat Target Baru</h2>
        <form onSubmit={handleCreateGoal} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Nama target (mis. Dana Darurat)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min="1"
            placeholder="Nominal target (IDR)"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums"
          />
          <input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <Button type="submit">Tambah Target</Button>
        </form>
      </Card>

      {goals.length === 0 ? (
        <EmptyState title="Belum ada target tabungan" description="Buat target pertamamu di atas." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {goals.map((g) => (
            <Card key={g.id}>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">{g.name}</h3>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {g.progressPercentage}%
                </span>
              </div>
              <p className="mt-2 text-sm tabular-nums">
                {formatCurrency(g.currentAmount, g.currency)} / {formatCurrency(g.targetAmount, g.currency)}
              </p>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(100, g.progressPercentage)}%` }}
                />
              </div>
              {g.monthsLeft > 0 && (
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  Tenggat {g.deadline?.slice(0, 10)} ({g.monthsLeft} bulan lagi) • Saran setoran:{' '}
                  <strong className="tabular-nums">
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
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm tabular-nums"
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
