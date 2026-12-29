import { describe, expect, it } from 'vitest';
import { categorizeIndonesianMerchant } from './merchant-categorizer';

describe('categorizeIndonesianMerchant (Agent Merchant Classification Skill)', () => {
  it('classifies SPBU, Pertamina, Shell, and fuel/transport merchants as Transportasi', () => {
    expect(
      categorizeIndonesianMerchant({ merchant: 'SPBU 34.12801 TEBET' }).categoryName,
    ).toBe('Transportasi');
    expect(
      categorizeIndonesianMerchant({ merchant: 'PERTAMINA PASTI PAS' }).categoryName,
    ).toBe('Transportasi');
    expect(
      categorizeIndonesianMerchant({ merchant: 'SHELL SUDIRMAN', text: 'Isi bensin Pertamax' })
        .categoryName,
    ).toBe('Transportasi');
    expect(
      categorizeIndonesianMerchant({ merchant: 'PARKIR MALL GRAND INDONESIA' }).categoryName,
    ).toBe('Transportasi');
  });

  it('classifies warung makan, warteg, burjo, warmindo, warkop, and Indonesian eateries as Makan & Minum', () => {
    const samples = [
      'WARUNG MAKAN BU TINI',
      'WARTEG KHARISMA BAHARI',
      'BURJO BORNEO JOGJA',
      'WARMINDO ABANG ADEK',
      'WARKOP DKI KEMANG',
      'ANGKRINGAN MAS BAGUS',
      'RM PADANG SEDERHANA',
      'PECEL LELE LAMONGAN 99',
      'BAKSO MALANG CAK MAN',
      'ES TEH SOLO',
      'KOPI KENANGAN SCBD',
    ];

    for (const merchant of samples) {
      const res = categorizeIndonesianMerchant({ merchant });
      expect(res.categoryName, `expected Makan & Minum for "${merchant}"`).toBe('Makan & Minum');
      expect(res.confidence).toBeGreaterThanOrEqual(85);
    }
  });

  it('prioritizes merchant over platform footer text (e.g., GoPay/Gojek email at a Warteg or Burjo)', () => {
    const res = categorizeIndonesianMerchant({
      merchant: 'WARTEG BAHARI JAYA',
      text: 'Pembayaran QRIS berhasil sebesar Rp 22.000. Terima kasih telah menggunakan layanan Gojek / GoPay.',
      type: 'EXPENSE',
    });
    expect(res.categoryName).toBe('Makan & Minum');

    const burjoRes = categorizeIndonesianMerchant({
      merchant: 'BURJO MOTO GP',
      text: 'Transaksi QRIS GoPay via Gojek berhasil Rp 18.000',
      type: 'EXPENSE',
    });
    expect(burjoRes.categoryName).toBe('Makan & Minum');

    const goFoodRes = categorizeIndonesianMerchant({
      merchant: 'GoFood Ayam Geprek Bensu',
      text: 'Pembayaran Gojek GoFood Rp 35.000',
      type: 'EXPENSE',
    });
    expect(goFoodRes.categoryName).toBe('Makan & Minum');
  });

  it('classifies other Indonesian categories accurately (utilitas, kesehatan, hiburan, belanja, sosial, pendapatan)', () => {
    expect(categorizeIndonesianMerchant({ merchant: 'PLN TOKEN LISTRIK' }).categoryName).toBe(
      'Tagihan & Utilitas',
    );
    expect(categorizeIndonesianMerchant({ merchant: 'APOTEK K-24 MENTENG' }).categoryName).toBe(
      'Kesehatan',
    );
    expect(categorizeIndonesianMerchant({ merchant: 'NETFLIX.COM' }).categoryName).toBe(
      'Hiburan & Langganan',
    );
    expect(categorizeIndonesianMerchant({ merchant: 'INDOMARET SUDIRMAN' }).categoryName).toBe(
      'Belanja Kebutuhan',
    );
    expect(categorizeIndonesianMerchant({ merchant: 'KITABISA DONASI' }).categoryName).toBe(
      'Keluarga & Sosial',
    );
    expect(categorizeIndonesianMerchant({ merchant: 'LAUNDRY KILOAN BERSIH' }).categoryName).toBe(
      'Tempat Tinggal',
    );
    expect(
      categorizeIndonesianMerchant({
        merchant: 'PT MAJU BERSAMA',
        text: 'Transfer masuk gaji bulanan',
        type: 'INCOME',
      }).categoryName,
    ).toBe('Gaji');
  });

  it('falls back cleanly to Pengeluaran Lainnya / Pemasukan Lainnya when unknown', () => {
    expect(
      categorizeIndonesianMerchant({ merchant: 'TOKO ABC XYZ 123', type: 'EXPENSE' }).categoryName,
    ).toBe('Pengeluaran Lainnya');
    expect(
      categorizeIndonesianMerchant({ merchant: 'BUDI SANTOSO', type: 'INCOME' }).categoryName,
    ).toBe('Pemasukan Lainnya');
  });
});
