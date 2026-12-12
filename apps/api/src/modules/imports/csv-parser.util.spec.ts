import { describe, expect, it } from 'vitest';
import {
  mapCsvRows,
  parseCsvContent,
  parseFlexibleAmount,
  parseFlexibleDate,
} from './csv-parser.util';

describe('csv-parser.util', () => {
  it('parses Indonesian and US currency formats accurately', () => {
    expect(parseFlexibleAmount('Rp 1.500.000')?.toFixed(2)).toBe('1500000.00');
    expect(parseFlexibleAmount('1.500.000,75')?.toFixed(2)).toBe('1500000.75');
    expect(parseFlexibleAmount('35,000.50')?.toFixed(2)).toBe('35000.50');
    expect(parseFlexibleAmount('(45.000)')?.toFixed(2)).toBe('-45000.00');
  });

  it('parses DD/MM/YYYY and YYYY-MM-DD dates', () => {
    expect(parseFlexibleDate('15/05/2026')?.toISOString().slice(0, 10)).toBe('2026-05-15');
    expect(parseFlexibleDate('2026-05-01')?.toISOString().slice(0, 10)).toBe('2026-05-01');
  });

  it('maps Indonesian bank CSV rows and generates consistent dedupe hashes', () => {
    const csv = [
      'Tanggal;Keterangan;Tipe;Jumlah',
      '01/05/2026;GAJI BULANAN;CR;10.000.000',
      '02/05/2026;QRIS WARTEG BAHARI;DB;35.000',
      '02/05/2026;QRIS WARTEG BAHARI;DB;35.000',
    ].join('\n');

    const { headers, rows } = parseCsvContent(csv);
    expect(headers).toEqual(['Tanggal', 'Keterangan', 'Tipe', 'Jumlah']);

    const { parsed, errors } = mapCsvRows('acc-bca', rows, {
      dateColumn: 'Tanggal',
      descriptionColumn: 'Keterangan',
      typeColumn: 'Tipe',
      amountColumn: 'Jumlah',
    });

    expect(errors).toHaveLength(0);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].type).toBe('INCOME');
    expect(parsed[0].amount).toBe('10000000.00');
    expect(parsed[1].type).toBe('EXPENSE');
    expect(parsed[1].amount).toBe('35000.00');
    // Baris ke-2 dan ke-3 identik -> hash duplikat harus sama persis
    expect(parsed[1].dedupeHash).toBe(parsed[2].dedupeHash);
  });
});
