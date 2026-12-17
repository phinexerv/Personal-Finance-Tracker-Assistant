'use client';

import React, { useMemo, useState } from 'react';
import { ShieldCheck, Target } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  calculateEmergencyFund,
  formatRp,
  type JobStabilityProfile,
  type MaritalDependentsProfile,
} from '@/lib/calculators-math';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

export function EmergencyFundCalculator() {
  const { toast, triggerRefresh } = useAppContext();
  const [monthlyExpense, setMonthlyExpense] = useState(5_000_000);
  const [monthlyDebt, setMonthlyDebt] = useState(1_000_000);
  const [currentSaved, setCurrentSaved] = useState(12_000_000);
  const [monthlySavingAbility, setMonthlySavingAbility] = useState(2_000_000);
  const [dependents, setDependents] = useState<MaritalDependentsProfile>('single');
  const [jobStability, setJobStability] = useState<JobStabilityProfile>('stable');
  const [customTargetMonths, setCustomTargetMonths] = useState<number | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);

  const baseResult = useMemo(
    () =>
      calculateEmergencyFund({
        monthlyExpense,
        monthlyDebt,
        currentSaved,
        monthlySavingAbility,
        dependents,
        jobStability,
      }),
    [monthlyExpense, monthlyDebt, currentSaved, monthlySavingAbility, dependents, jobStability],
  );

  const result = useMemo(() => {
    if (customTargetMonths === null) return baseResult;
    const months = Math.max(1, Math.min(24, customTargetMonths));
    const targetAmount = Math.round(baseResult.monthlyCoreNeed * months);
    const saved = Math.max(0, currentSaved || 0);
    const gapAmount = Math.max(0, targetAmount - saved);
    const progressPercent =
      targetAmount > 0 ? Math.min(100, Math.round((saved / targetAmount) * 100)) : 100;
    const saveRate = Math.max(0, monthlySavingAbility || 0);
    const monthsToReach = gapAmount === 0 ? 0 : saveRate > 0 ? Math.ceil(gapAmount / saveRate) : null;

    return {
      ...baseResult,
      recommendedMonths: months,
      targetAmount,
      gapAmount,
      progressPercent,
      monthsToReach,
      allocations: baseResult.allocations.map((a) => ({
        ...a,
        amount: Math.round(targetAmount * (a.percent / 100)),
      })),
    };
  }, [baseResult, customTargetMonths, currentSaved, monthlySavingAbility]);

  async function saveToFinTrackGoal() {
    if (result.targetAmount <= 0) return;
    setSavingGoal(true);
    try {
      const targetDate = result.monthsToReach
        ? new Date(Date.now() + result.monthsToReach * 30 * 24 * 3600 * 1000)
        : null;
      await apiClient.createGoal({
        name: `Dana Darurat ${result.recommendedMonths} Bulan`,
        targetAmount: String(result.targetAmount),
        currentAmount: String(Math.min(result.targetAmount, Math.max(0, currentSaved))),
        currency: 'IDR',
        deadline: targetDate,
        icon: 'shield',
        color: '#2528D0',
        note: `Target ideal ${result.recommendedMonths}x kebutuhan pokok (${formatRp(result.monthlyCoreNeed)}/bln).`,
      });
      triggerRefresh();
      toast('Target Dana Darurat berhasil ditautkan ke menu Target!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membuat target tabungan', 'error');
    } finally {
      setSavingGoal(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      <Card className="lg:col-span-6 space-y-4">
        <div>
          <h2 className="ios-title text-lg">Profil Pengeluaran &amp; Risiko</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Hitung kebutuhan dana darurat ideal sesuai tanggungan dan kestabilan penghasilan.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Pengeluaran Pokok / Bulan (Rp)
            </label>
            <CurrencyInput
              currency="IDR"
              value={monthlyExpense}
              onValueChange={(_, num) => setMonthlyExpense(num)}
              className="mt-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Cicilan Wajib / Bulan (Rp)
            </label>
            <CurrencyInput
              currency="IDR"
              value={monthlyDebt}
              onValueChange={(_, num) => setMonthlyDebt(num)}
              className="mt-1.5"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Status &amp; Tanggungan
            </label>
            <select
              value={dependents}
              onChange={(e) => setDependents(e.target.value as MaritalDependentsProfile)}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm"
            >
              <option value="single">Lajang (Tanpa Tanggungan)</option>
              <option value="married_no_kids">Menikah (Belum Ada Anak)</option>
              <option value="married_1_2_kids">Menikah (1–2 Tanggungan)</option>
              <option value="family_3_plus">Keluarga (3+ Tanggungan)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Stabilitas Penghasilan
            </label>
            <select
              value={jobStability}
              onChange={(e) => setJobStability(e.target.value as JobStabilityProfile)}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm"
            >
              <option value="stable">Gaji Tetap Stabil</option>
              <option value="moderate">Komisi / Kontrak</option>
              <option value="freelance">Freelance / Pengusaha</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Dana Darurat Tersedia Saat Ini (Rp)
            </label>
            <CurrencyInput
              currency="IDR"
              value={currentSaved}
              onValueChange={(_, num) => setCurrentSaved(num)}
              className="mt-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Kemampuan Menabung / Bulan (Rp)
            </label>
            <CurrencyInput
              currency="IDR"
              value={monthlySavingAbility}
              onValueChange={(_, num) => setMonthlySavingAbility(num)}
              className="mt-1.5"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
            Target Durasi Dana Darurat (Fleksibel mulai 1 Bulan)
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCustomTargetMonths(null)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                customTargetMonths === null
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                  : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Otomatis ({baseResult.recommendedMonths} Bln)
            </button>
            {[1, 2, 3, 6, 9, 12].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setCustomTargetMonths(m)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                  customTargetMonths === m
                    ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                    : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {m} Bulan
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="lg:col-span-6 space-y-5">
        <Card className="ios-indigo-glass text-white space-y-4">
          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80">
              <ShieldCheck className="h-4 w-4" />
              Target Ideal ({result.recommendedMonths}× Pengeluaran)
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold tabular-nums">
              {result.progressPercent}% tercapai
            </span>
          </div>
          <p className="relative z-10 text-3xl font-bold tabular-nums tracking-tight">
            {formatRp(result.targetAmount)}
          </p>

          <div className="relative z-10 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-emerald-300 transition-all duration-500"
              style={{ width: `${result.progressPercent}%` }}
            />
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-white/85">
            <span>
              Kekurangan: <strong className="tabular-nums">{formatRp(result.gapAmount)}</strong>
            </span>
            <span>
              Estimasi tercapai:{' '}
              <strong>
                {result.monthsToReach === 0
                  ? 'Sudah tercapai!'
                  : result.monthsToReach !== null
                    ? `${result.monthsToReach} bulan (~${(result.monthsToReach / 12).toFixed(1)} thn)`
                    : 'Isi nominal tabungan/bln'}
              </strong>
            </span>
          </div>

          <div className="relative z-10 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={savingGoal}
              onClick={saveToFinTrackGoal}
              className="!bg-white !text-[#0B0D14] hover:!bg-white/90"
            >
              <Target className="h-3.5 w-3.5" />
              {savingGoal ? 'Menyimpan...' : 'Tautkan ke Target Finance Fleur'}
            </Button>
          </div>
        </Card>

        <Card className="space-y-3.5">
          <h3 className="ios-title text-base">Saran Alokasi Instrumen Likuid</h3>
          <div className="space-y-2.5">
            {result.allocations.map((item) => (
              <div
                key={item.name}
                className="rounded-2xl bg-surface-muted/50 p-3.5 border border-[var(--hairline)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {item.name} ({item.percent}%)
                  </span>
                  <span className="text-sm font-bold text-primary tabular-nums">
                    {formatRp(item.amount)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{item.note}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
