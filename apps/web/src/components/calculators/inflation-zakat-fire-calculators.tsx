'use client';

import React, { useMemo, useState } from 'react';
import { Flame, Scale, Target } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '@/lib/api';
import {
  calculateFire,
  calculateInflation,
  calculateZakat,
  formatCompactRp,
  formatRp,
} from '@/lib/calculators-math';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

// =========================================================
// 6. KALKULATOR DAMPAK INFLASI NILAI UANG
// =========================================================
export function InflationCalculator() {
  const { theme } = useAppContext();
  const [amount, setAmount] = useState(100_000_000);
  const [annualInflationPercent, setAnnualInflationPercent] = useState(4.5);
  const [years, setYears] = useState(10);

  const result = useMemo(
    () => calculateInflation({ amount, annualInflationPercent, years }),
    [amount, annualInflationPercent, years],
  );

  const gridStroke = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const axisColor = theme === 'dark' ? 'rgba(203,213,225,0.72)' : '#64748B';

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      <Card className="lg:col-span-5 space-y-4">
        <div>
          <h2 className="ios-title text-lg">Simulasi Inflasi Tahunan</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Lihat berapa daya beli uangmu yang tergerus dan target nominal agar nilainya tetap utuh.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Nilai Uang Saat Ini (Rp)
          </label>
          <input
            type="number"
            min={0}
            step={5_000_000}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-[var(--text-secondary)]">Asumsi Inflasi / Tahun</span>
            <span className="text-primary tabular-nums">{annualInflationPercent}% / tahun</span>
          </div>
          <input
            type="range"
            min={1}
            max={15}
            step={0.5}
            value={annualInflationPercent}
            onChange={(e) => setAnnualInflationPercent(Number(e.target.value))}
            className="mt-2 w-full accent-[#2528D0]"
          />
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Rata-rata inflasi Indonesia 10 tahun terakhir berkisar 3%–5% per tahun.
          </p>
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-[var(--text-secondary)]">Jangka Waktu</span>
            <span className="text-primary tabular-nums">{years} tahun</span>
          </div>
          <input
            type="range"
            min={1}
            max={40}
            step={1}
            value={years}
            onChange={(e) => setYears(Number(e.target.value))}
            className="mt-2 w-full accent-[#2528D0]"
          />
        </div>
      </Card>

      <div className="lg:col-span-7 space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card className="ios-indigo-glass text-white">
            <p className="relative z-10 text-xs text-white/75">
              Daya Beli Setara {years} Tahun Lagi
            </p>
            <p className="relative z-10 mt-1.5 text-2xl font-bold tabular-nums">
              {formatRp(result.futurePurchasingPower)}
            </p>
            <p className="relative z-10 mt-1 text-xs text-rose-200 tabular-nums">
              Tergerus -{result.erosionPercent}% ({formatRp(result.valueLost)})
            </p>
          </Card>

          <Card>
            <p className="text-xs text-[var(--text-secondary)]">
              Nominal Dibutuhkan Agar Nilai Tetap Sama
            </p>
            <p className="mt-1.5 text-2xl font-bold text-primary tabular-nums">
              {formatRp(result.requiredFutureNominal)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Target minimal agar tidak kalah oleh inflasi {annualInflationPercent}%/thn.
            </p>
          </Card>
        </div>

        <Card className="space-y-3">
          <h3 className="ios-title text-base">Grafik Daya Beli vs Target Nominal</h3>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.schedule} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactRp(Number(v))}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(val: number, name: string) => [
                    formatRp(val),
                    name === 'purchasingPower' ? 'Daya Beli Riil' : 'Target Nominal Setara',
                  ]}
                  contentStyle={{
                    borderRadius: '16px',
                    border: '1px solid var(--border)',
                    background: 'var(--option-bg)',
                    color: 'var(--option-fg)',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  formatter={(val) =>
                    val === 'purchasingPower' ? 'Daya Beli Riil' : 'Target Nominal Setara'
                  }
                  wrapperStyle={{ fontSize: '12px' }}
                />
                <Line type="monotone" dataKey="requiredNominal" stroke="#0EA5E9" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="purchasingPower" stroke="#EF4444" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}

// =========================================================
// 7. KALKULATOR ZAKAT (PENGHASILAN & MAAL)
// =========================================================
export function ZakatCalculator() {
  const [mode, setMode] = useState<'penghasilan' | 'maal'>('penghasilan');
  const [goldPricePerGram, setGoldPricePerGram] = useState(1_750_000);
  const [monthlyIncome, setMonthlyIncome] = useState(15_000_000);
  const [monthlyBonus, setMonthlyBonus] = useState(0);
  const [monthlyBasicDebt, setMonthlyBasicDebt] = useState(0);
  const [maalSavings, setMaalSavings] = useState(120_000_000);
  const [maalGoldAndInvestments, setMaalGoldAndInvestments] = useState(60_000_000);
  const [maalShortTermDebt, setMaalShortTermDebt] = useState(10_000_000);

  const result = useMemo(
    () =>
      calculateZakat({
        mode,
        goldPricePerGram,
        monthlyIncome,
        monthlyBonus,
        monthlyBasicDebt,
        maalSavings,
        maalGoldAndInvestments,
        maalShortTermDebt,
      }),
    [
      mode,
      goldPricePerGram,
      monthlyIncome,
      monthlyBonus,
      monthlyBasicDebt,
      maalSavings,
      maalGoldAndInvestments,
      maalShortTermDebt,
    ],
  );

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      <Card className="lg:col-span-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="ios-title text-lg">Perhitungan Zakat 2,5%</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Mengacu pada nisab standar 85 gram emas murni.
            </p>
          </div>
          <div className="ios-glass-pill inline-flex rounded-full p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('penghasilan')}
              className={`rounded-full px-3.5 py-1.5 transition-all ${
                mode === 'penghasilan'
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Penghasilan
            </button>
            <button
              type="button"
              onClick={() => setMode('maal')}
              className={`rounded-full px-3.5 py-1.5 transition-all ${
                mode === 'maal'
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Zakat Maal
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Harga Emas per Gram Saat Ini (Rp)
          </label>
          <input
            type="number"
            min={500000}
            step={25000}
            value={goldPricePerGram}
            onChange={(e) => setGoldPricePerGram(Number(e.target.value))}
            className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
          />
          <p className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
            Nisab 85g emas: {formatRp(result.nisabYearly)} / tahun ({formatRp(result.nisabMonthly)} / bulan)
          </p>
        </div>

        {mode === 'penghasilan' ? (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Penghasilan / Gaji Bulanan (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500000}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Bonus / Pendapatan Lainnya (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={250000}
                value={monthlyBonus}
                onChange={(e) => setMonthlyBonus(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Utang / Kewajiban Jatuh Tempo Bulan Ini (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={250000}
                value={monthlyBasicDebt}
                onChange={(e) => setMonthlyBasicDebt(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Uang Tunai, Tabungan &amp; Deposito (Haul ≥ 1 Thn)
              </label>
              <input
                type="number"
                min={0}
                step={1_000_000}
                value={maalSavings}
                onChange={(e) => setMaalSavings(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Nilai Emas, Saham &amp; Reksadana (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={1_000_000}
                value={maalGoldAndInvestments}
                onChange={(e) => setMaalGoldAndInvestments(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Utang Jatuh Tempo (Pengurang Harta)
              </label>
              <input
                type="number"
                min={0}
                step={500000}
                value={maalShortTermDebt}
                onChange={(e) => setMaalShortTermDebt(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>
        )}
      </Card>

      <div className="lg:col-span-6 space-y-5">
        <Card className="ios-indigo-glass text-white space-y-4">
          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80">
              <Scale className="h-4 w-4" />
              Status Nisab
            </span>
            <span
              className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                result.isWajib
                  ? 'bg-emerald-400/25 text-emerald-200'
                  : 'bg-white/20 text-white/85'
              }`}
            >
              {result.isWajib ? 'Wajib Zakat' : 'Belum Mencapai Nisab'}
            </span>
          </div>

          <div className="relative z-10">
            <p className="text-xs text-white/75">
              {mode === 'penghasilan' ? 'Zakat Penghasilan / Bulan (2,5%)' : 'Zakat Maal / Tahun (2,5%)'}
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums">{formatRp(result.zakatAmount)}</p>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs tabular-nums">
            <div>
              <span className="text-white/70">Total Bersih Dihitung</span>
              <p className="font-semibold">{formatRp(result.netZakatableAmount)}</p>
            </div>
            <div>
              <span className="text-white/70">
                {result.isWajib ? 'Setara Tahunan' : 'Selisih Menuju Nisab'}
              </span>
              <p className="font-semibold">
                {result.isWajib
                  ? formatRp(result.zakatYearlyEquivalent)
                  : formatRp(result.shortfallToNisab)}
              </p>
            </div>
          </div>
        </Card>

        <Card className="space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
          <h3 className="ios-title text-sm text-[var(--text-primary)]">Catatan Ringkas</h3>
          <p>
            • <strong>Zakat Penghasilan</strong>: 2,5% dari penghasilan bersih bulanan jika mencapai
            nisab bulanan (setara 1/12 dari 85 gram emas).
          </p>
          <p>
            • <strong>Zakat Maal</strong>: 2,5% dari total harta simpanan bersih yang telah dimiliki
            selama minimal 1 tahun hijriah (haul) dan mencapai nisab 85 gram emas.
          </p>
        </Card>
      </div>
    </div>
  );
}

// =========================================================
// 8. KALKULATOR FIRE (FINANCIAL INDEPENDENCE, RETIRE EARLY)
// =========================================================
export function FireCalculator() {
  const { theme, toast, triggerRefresh } = useAppContext();
  const [currentAge, setCurrentAge] = useState(27);
  const [monthlyExpense, setMonthlyExpense] = useState(8_000_000);
  const [currentPortfolio, setCurrentPortfolio] = useState(150_000_000);
  const [monthlyInvestment, setMonthlyInvestment] = useState(5_000_000);
  const [expectedReturnPercent, setExpectedReturnPercent] = useState(10);
  const [inflationPercent, setInflationPercent] = useState(4);
  const [safeWithdrawalPercent, setSafeWithdrawalPercent] = useState(4);
  const [savingGoal, setSavingGoal] = useState(false);

  const result = useMemo(
    () =>
      calculateFire({
        currentAge,
        monthlyExpense,
        currentPortfolio,
        monthlyInvestment,
        expectedReturnPercent,
        inflationPercent,
        safeWithdrawalPercent,
      }),
    [
      currentAge,
      monthlyExpense,
      currentPortfolio,
      monthlyInvestment,
      expectedReturnPercent,
      inflationPercent,
      safeWithdrawalPercent,
    ],
  );

  async function saveFireGoal() {
    if (result.fireNumberToday <= 0) return;
    setSavingGoal(true);
    try {
      const deadline =
        result.yearsToFire !== null
          ? new Date(Date.now() + result.yearsToFire * 365 * 24 * 3600 * 1000)
          : null;
      await apiClient.createGoal({
        name: `Target FIRE (${safeWithdrawalPercent}% Rule)`,
        targetAmount: String(result.fireNumberToday),
        currentAmount: String(Math.min(result.fireNumberToday, Math.max(0, currentPortfolio))),
        currency: 'IDR',
        deadline,
        icon: 'flame',
        color: '#F97316',
        note: `Kebebasan finansial untuk biaya hidup ${formatRp(monthlyExpense)}/bulan.`,
      });
      triggerRefresh();
      toast('Target FIRE berhasil ditautkan ke menu Target!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan target FIRE', 'error');
    } finally {
      setSavingGoal(false);
    }
  }

  const gridStroke = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const axisColor = theme === 'dark' ? 'rgba(203,213,225,0.72)' : '#64748B';

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      <Card className="lg:col-span-5 space-y-4">
        <div>
          <h2 className="ios-title text-lg">Rencana Kebebasan Finansial</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Menggunakan nilai riil (disesuaikan inflasi) dan aturan Safe Withdrawal Rate.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Usia Saat Ini
            </label>
            <input
              type="number"
              min={15}
              max={75}
              value={currentAge}
              onChange={(e) => setCurrentAge(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Withdrawal Rate (%)
            </label>
            <input
              type="number"
              min={2}
              max={8}
              step={0.5}
              value={safeWithdrawalPercent}
              onChange={(e) => setSafeWithdrawalPercent(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Biaya Hidup Target / Bulan (Rp)
          </label>
          <input
            type="number"
            min={0}
            step={500000}
            value={monthlyExpense}
            onChange={(e) => setMonthlyExpense(Number(e.target.value))}
            className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Aset Investasi Saat Ini (Rp)
          </label>
          <input
            type="number"
            min={0}
            step={5_000_000}
            value={currentPortfolio}
            onChange={(e) => setCurrentPortfolio(Number(e.target.value))}
            className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Investasi Rutin / Bulan (Rp)
          </label>
          <input
            type="number"
            min={0}
            step={500000}
            value={monthlyInvestment}
            onChange={(e) => setMonthlyInvestment(Number(e.target.value))}
            className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Return / Thn (%)
            </label>
            <input
              type="number"
              min={1}
              max={25}
              step={0.5}
              value={expectedReturnPercent}
              onChange={(e) => setExpectedReturnPercent(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Inflasi / Thn (%)
            </label>
            <input
              type="number"
              min={0}
              max={15}
              step={0.5}
              value={inflationPercent}
              onChange={(e) => setInflationPercent(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>
      </Card>

      <div className="lg:col-span-7 space-y-5">
        <Card className="ios-indigo-glass text-white space-y-4">
          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80">
              <Flame className="h-4 w-4 text-amber-300" />
              Angka FIRE Kamu (Nilai Hari Ini)
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold tabular-nums">
              {result.currentProgressPercent}% tercapai
            </span>
          </div>

          <p className="relative z-10 text-3xl font-bold tabular-nums tracking-tight">
            {formatRp(result.fireNumberToday)}
          </p>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-white/85">
            <span>
              Estimasi Pensiun Dini:{' '}
              <strong>
                {result.fireAge !== null
                  ? `Usia ${result.fireAge} tahun (${result.yearsToFire} tahun lagi)`
                  : '> 45 tahun (tingkatkan setoran bulanan)'}
              </strong>
            </span>
            <span>Return riil: {result.realReturnPercent}%/thn</span>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-2 border-t border-white/15 pt-3 text-xs tabular-nums">
            <div>
              <span className="text-white/70">Lean FIRE (75%)</span>
              <p className="font-semibold">{formatCompactRp(result.leanFireNumber)}</p>
            </div>
            <div>
              <span className="text-white/70">Regular FIRE</span>
              <p className="font-semibold">{formatCompactRp(result.fireNumberToday)}</p>
            </div>
            <div>
              <span className="text-white/70">Fat FIRE (150%)</span>
              <p className="font-semibold">{formatCompactRp(result.fatFireNumber)}</p>
            </div>
          </div>

          <div className="relative z-10 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={savingGoal}
              onClick={saveFireGoal}
              className="!bg-white !text-[#0B0D14] hover:!bg-white/90"
            >
              <Target className="h-3.5 w-3.5" />
              {savingGoal ? 'Menyimpan...' : 'Tautkan ke Target Finance Fleur'}
            </Button>
          </div>
        </Card>

        <Card className="space-y-3">
          <h3 className="ios-title text-base">Proyeksi Portofolio Menuju Target FIRE</h3>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={result.schedule} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="fireGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F97316" stopOpacity={0.42} />
                    <stop offset="100%" stopColor="#F97316" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactRp(Number(v))}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(val: number, name: string) => [
                    formatRp(val),
                    name === 'portfolio' ? 'Portofolio Riil' : 'Target FIRE',
                  ]}
                  contentStyle={{
                    borderRadius: '16px',
                    border: '1px solid var(--border)',
                    background: 'var(--option-bg)',
                    color: 'var(--option-fg)',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="portfolio" stroke="#F97316" strokeWidth={2.5} fill="url(#fireGrad)" />
                <Area type="monotone" dataKey="fireTarget" stroke="#10B981" strokeWidth={2} strokeDasharray="5 5" fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
