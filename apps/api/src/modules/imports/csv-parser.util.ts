import Decimal from 'decimal.js';
import { parse } from 'csv-parse/sync';
import { sha256 } from '../../common/utils/crypto';
import { toFixedMoneyString } from '@fintrack/shared';

export interface CsvColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string;
  debitColumn?: string;
  creditColumn?: string;
  typeColumn?: string;
  merchantColumn?: string;
  defaultExpenseCategoryId?: string;
  defaultIncomeCategoryId?: string;
}

export interface ParsedCsvRow {
  rowNumber: number;
  date: Date;
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  merchant: string;
  note: string;
  dedupeHash: string;
}

export function detectCsvDelimiter(content: string): ',' | ';' {
  const firstLine = content.split(/\r?\n/)[0] ?? '';
  const commas = (firstLine.match(/,/g) ?? []).length;
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  return semicolons > commas ? ';' : ',';
}

export function parseCsvContent(content: string): { headers: string[]; rows: Record<string, string>[] } {
  const cleaned = content.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { headers: [], rows: [] };
  }
  const delimiter = detectCsvDelimiter(cleaned);
  const rows = parse(cleaned, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    delimiter,
    relax_column_count: true,
  }) as Record<string, string>[];

  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  return { headers, rows };
}

/**
 * Mengurai berbagai format angka mutasi bank Indonesia & internasional:
 * "Rp 1.500.000", "1.500.000,00", "35,000.50", "-35000", "(50.000)"
 */
export function parseFlexibleAmount(raw: string | undefined): Decimal | null {
  if (!raw) return null;
  let str = raw.trim();
  if (!str || str === '-') return null;

  let negative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    negative = true;
    str = str.slice(1, -1);
  }
  if (str.startsWith('-')) {
    negative = true;
    str = str.slice(1);
  }

  str = str.replace(/rp\.?/gi, '').replace(/\s+/g, '');

  // Jika ada titik DAN koma, pemisah terakhir dianggap desimal
  const lastDot = str.lastIndexOf('.');
  const lastComma = str.lastIndexOf(',');
  if (lastDot !== -1 && lastComma !== -1) {
    if (lastComma > lastDot) {
      // Format Indonesia/Eropa: 1.500.000,50
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // Format US: 1,500,000.50
      str = str.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    // Cek apakah koma adalah desimal (<= 2 digit di belakang) atau pemisah ribuan
    const afterComma = str.slice(lastComma + 1);
    if (afterComma.length <= 2) {
      str = str.replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (lastDot !== -1) {
    const afterDot = str.slice(lastDot + 1);
    const dotCount = (str.match(/\./g) ?? []).length;
    if (dotCount > 1 || afterDot.length === 3) {
      // Format ribuan Indonesia: 1.500.000 atau 35.000
      str = str.replace(/\./g, '');
    }
  }

  if (!/^\d+(\.\d+)?$/.test(str)) return null;
  const dec = new Decimal(str);
  return negative ? dec.negated() : dec;
}

export function parseFlexibleDate(raw: string | undefined): Date | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD atau ISO
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY atau DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    }
  }

  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function buildDedupeHash(
  accountId: string,
  date: Date,
  type: 'INCOME' | 'EXPENSE',
  amount: string,
  description: string,
): string {
  const normalizedDesc = description.trim().toLowerCase().replace(/\s+/g, ' ');
  const dateKey = date.toISOString().slice(0, 10);
  return sha256(`${accountId}|${dateKey}|${type}|${toFixedMoneyString(amount)}|${normalizedDesc}`);
}

export function mapCsvRows(
  accountId: string,
  rows: Record<string, string>[],
  mapping: CsvColumnMapping,
): { parsed: ParsedCsvRow[]; errors: Array<{ rowNumber: number; reason: string }> } {
  const parsed: ParsedCsvRow[] = [];
  const errors: Array<{ rowNumber: number; reason: string }> = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 2; // baris 1 = header
    const date = parseFlexibleDate(row[mapping.dateColumn]);
    if (!date) {
      errors.push({ rowNumber, reason: 'Format tanggal tidak valid' });
      return;
    }

    const description = (row[mapping.descriptionColumn] ?? '').trim();
    const merchant = mapping.merchantColumn
      ? (row[mapping.merchantColumn] ?? description).trim()
      : description.slice(0, 150);

    let type: 'INCOME' | 'EXPENSE' | null = null;
    let absAmount: Decimal | null = null;

    if (mapping.debitColumn || mapping.creditColumn) {
      const debit = mapping.debitColumn ? parseFlexibleAmount(row[mapping.debitColumn]) : null;
      const credit = mapping.creditColumn ? parseFlexibleAmount(row[mapping.creditColumn]) : null;
      if (credit && credit.abs().greaterThan(0)) {
        type = 'INCOME';
        absAmount = credit.abs();
      } else if (debit && debit.abs().greaterThan(0)) {
        type = 'EXPENSE';
        absAmount = debit.abs();
      }
    } else if (mapping.amountColumn) {
      const amt = parseFlexibleAmount(row[mapping.amountColumn]);
      if (amt && !amt.isZero()) {
        absAmount = amt.abs();
        if (mapping.typeColumn) {
          const typeVal = (row[mapping.typeColumn] ?? '').trim().toUpperCase();
          if (['CR', 'CREDIT', 'KREDIT', 'IN', 'INCOME', 'MASUK'].includes(typeVal)) {
            type = 'INCOME';
          } else if (['DB', 'DR', 'DEBIT', 'OUT', 'EXPENSE', 'KELUAR'].includes(typeVal)) {
            type = 'EXPENSE';
          }
        }
        if (!type) {
          type = amt.isNegative() ? 'EXPENSE' : 'INCOME';
        }
      }
    }

    if (!type || !absAmount || absAmount.lessThanOrEqualTo(0)) {
      errors.push({ rowNumber, reason: 'Nominal atau tipe transaksi tidak valid' });
      return;
    }

    const amountStr = toFixedMoneyString(absAmount);
    const dedupeHash = buildDedupeHash(accountId, date, type, amountStr, description || merchant);

    parsed.push({
      rowNumber,
      date,
      type,
      amount: amountStr,
      merchant: merchant || 'Mutasi Bank',
      note: description,
      dedupeHash,
    });
  });

  return { parsed, errors };
}
