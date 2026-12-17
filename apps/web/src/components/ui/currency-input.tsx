'use client';

import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

const CURRENCY_PREFIX: Record<string, string> = {
  IDR: 'Rp.',
  USD: '$',
  EUR: '€',
  GBP: '£',
  SGD: 'S$',
  MYR: 'RM',
  JPY: '¥',
  AUD: 'A$',
  CNY: '¥',
  KRW: '₩',
  THB: '฿',
  SAR: 'SAR',
  AED: 'AED',
  CHF: 'CHF',
  CAD: 'C$',
  HKD: 'HK$',
  NZD: 'NZ$',
  TWD: 'NT$',
  PHP: '₱',
  VND: '₫',
  INR: '₹',
  TRY: '₺',
  BND: 'B$',
  QAR: 'QAR',
};

export function getCurrencyPrefix(currency: string = 'IDR'): string {
  const code = currency.toUpperCase();
  return CURRENCY_PREFIX[code] ?? code;
}

/**
 * Formats a canonical numeric string (e.g. "30000000" or "12500.50") into
 * Indonesian display notation: "." for thousands, "," for decimals.
 */
export function formatIndonesianNumberString(raw: string | number): string {
  if (raw === '' || raw === null || raw === undefined) return '';
  const str = typeof raw === 'number' ? (Number.isFinite(raw) ? String(raw) : '') : raw.trim();
  if (!str) return '';

  const isNegative = str.startsWith('-');
  const unsigned = isNegative ? str.slice(1) : str;
  const [intRaw = '', decRaw] = unsigned.split('.');
  const cleanInt = intRaw.replace(/\D/g, '');
  if (!cleanInt && decRaw === undefined) return '';

  const normalizedInt = cleanInt.replace(/^0+(?=\d)/, '') || '0';
  const grouped = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const decPart = decRaw !== undefined ? `,${decRaw.replace(/\D/g, '').slice(0, 2)}` : '';
  return `${isNegative ? '-' : ''}${grouped}${decPart}`;
}

/**
 * Parses user-typed Indonesian currency input ("30.000.000,50") into
 * canonical numeric string ("30000000.50") suitable for API & JS Math.
 */
export function parseIndonesianNumberInput(
  input: string,
  allowDecimals: boolean = true,
): { canonical: string; display: string } {
  const cleaned = input.replace(/[^\d,]/g, '');
  if (!cleaned) return { canonical: '', display: '' };

  if (!allowDecimals) {
    const digits = cleaned.replace(/,/g, '');
    if (!digits) return { canonical: '', display: '' };
    const normalizedInt = digits.replace(/^0+(?=\d)/, '') || '0';
    return {
      canonical: normalizedInt,
      display: normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
    };
  }

  const firstComma = cleaned.indexOf(',');
  if (firstComma === -1) {
    const normalizedInt = cleaned.replace(/^0+(?=\d)/, '') || '0';
    return {
      canonical: normalizedInt,
      display: normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
    };
  }

  const intPart = cleaned.slice(0, firstComma).replace(/,/g, '');
  const decPart = cleaned
    .slice(firstComma + 1)
    .replace(/,/g, '')
    .slice(0, 2);

  const normalizedInt = intPart ? intPart.replace(/^0+(?=\d)/, '') || '0' : '0';
  const grouped = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return {
    canonical: decPart ? `${normalizedInt}.${decPart}` : normalizedInt,
    display: `${grouped},${decPart}`,
  };
}

interface CurrencyInputProps {
  value: string | number;
  onValueChange: (canonicalValue: string, numericValue: number) => void;
  currency?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  allowDecimals?: boolean;
  id?: string;
  autoFocus?: boolean;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  className?: string;
  inputClassName?: string;
  'aria-label'?: string;
}

export function CurrencyInput({
  value,
  onValueChange,
  currency = 'IDR',
  placeholder = '0',
  required,
  disabled,
  allowDecimals = true,
  id,
  autoFocus,
  onKeyDown,
  className,
  inputClassName,
  'aria-label': ariaLabel,
}: CurrencyInputProps) {
  const [display, setDisplay] = useState<string>(() => formatIndonesianNumberString(value));

  useEffect(() => {
    // Sync external programmatic updates (e.g. reset form, edit draft loaded, currency swap)
    const currentCanonical = parseIndonesianNumberInput(display, allowDecimals).canonical;
    const incomingCanonical =
      value === '' || value === null || value === undefined ? '' : String(value).trim();

    if (incomingCanonical === '') {
      if (display !== '') setDisplay('');
      return;
    }

    const numCurrent = currentCanonical === '' ? NaN : Number(currentCanonical);
    const numIncoming = Number(incomingCanonical);
    const isTrailingComma = display.endsWith(',');
    if (!isTrailingComma && numCurrent !== numIncoming) {
      setDisplay(formatIndonesianNumberString(incomingCanonical));
    }
  }, [value, allowDecimals]);

  const prefix = getCurrencyPrefix(currency);
  const padLeftClass = prefix.length >= 4 ? 'pl-14' : prefix.length === 3 ? 'pl-12' : 'pl-10';

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const rawText = e.target.value;
    const { canonical, display: nextDisplay } = parseIndonesianNumberInput(rawText, allowDecimals);
    setDisplay(nextDisplay);
    onValueChange(canonical, canonical ? Number(canonical) : 0);
  }

  return (
    <div className={cn('relative flex items-center', className)}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 z-10 select-none text-xs sm:text-sm font-bold text-[var(--text-secondary)]"
      >
        {prefix}
      </span>
      <input
        id={id}
        type="text"
        inputMode={allowDecimals ? 'decimal' : 'numeric'}
        autoComplete="off"
        autoFocus={autoFocus}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={display}
        onChange={handleChange}
        onKeyDown={onKeyDown}
        className={cn(
          'w-full rounded-2xl border border-border py-2.5 pr-3.5 text-sm tabular-nums',
          padLeftClass,
          inputClassName,
        )}
      />
    </div>
  );
}
