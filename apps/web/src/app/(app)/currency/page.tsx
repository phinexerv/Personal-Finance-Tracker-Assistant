'use client';

import React from 'react';
import Link from 'next/link';
import { Calculator } from 'lucide-react';
import { CurrencyConverterCalculator } from '@/components/calculators/currency-converter-calculator';

export default function CurrencyPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-primary">Nilai Tukar Pasar Real-Time</p>
          <h1 className="ios-title mt-0.5 text-2xl sm:text-3xl">Konversi Mata Uang</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-2xl">
            Konversi Rupiah (IDR) ke berbagai mata uang dunia dengan kurs otomatis terbaru dan
            pantauan tren kenaikan/penurunan bulanan.
          </p>
        </div>
        <Link
          href="/calculators"
          className="ios-glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-all"
        >
          <Calculator className="h-3.5 w-3.5 text-primary" />
          Semua Kalkulator →
        </Link>
      </div>

      <CurrencyConverterCalculator />
    </div>
  );
}
