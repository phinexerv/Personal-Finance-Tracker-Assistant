import { describe, expect, it } from 'vitest';
import { parseBankEmail } from './bank-email-parser';

describe('bank-email-parser', () => {
  it('parses BCA QRIS expense email accurately', () => {
    const res = parseBankEmail({
      from: 'BCA <bca@bca.co.id>',
      subject: 'Notifikasi Transaksi Pembayaran QRIS Berhasil',
      body: `
        Halo Nasabah BCA,
        Transaksi pembayaran QRIS Anda berhasil diproses.
        Tanggal: 27 Des 2026
        Nama Merchant: KOPI KENANGAN GRAND INDONESIA
        Nominal: Rp 48.000,00
        No. Referensi: BCA992837461
        Saldo Akhir: Rp 5.200.000,00
      `,
    });

    expect(res.isTransaction).toBe(true);
    expect(res.detectedBank).toBe('BCA');
    expect(res.type).toBe('EXPENSE');
    expect(res.amount).toBe('48000.00');
    expect(res.currency).toBe('IDR');
    expect(res.transactionDate).toBe('2026-12-27');
    expect(res.merchant).toContain('KOPI KENANGAN');
    expect(res.referenceNumber).toBe('BCA992837461');
    expect(res.categoryHint).toBe('Makan & Minum');
  });

  it('parses Mandiri Livin incoming transfer (INCOME) accurately', () => {
    const res = parseBankEmail({
      from: "Livin' by Mandiri <noreply@bankmandiri.co.id>",
      subject: 'Dana Masuk ke Rekening Mandiri Anda',
      body: `
        Selamat! Transfer masuk telah diterima pada rekening Anda.
        Tanggal: 25/12/2026
        Pengirim: PT MAJU TEKNOLOGI NUSANTARA
        Nominal: IDR 8.500.000,00
        Keterangan: Gaji Bulan Desember
        No. Ref: MDR77123456
      `,
    });

    expect(res.isTransaction).toBe(true);
    expect(res.detectedBank).toBe('Bank Mandiri');
    expect(res.type).toBe('INCOME');
    expect(res.amount).toBe('8500000.00');
    expect(res.transactionDate).toBe('2026-12-25');
    expect(res.merchant).toContain('PT MAJU TEKNOLOGI');
    expect(res.categoryHint).toBe('Gaji');
  });

  it('parses Bank Jago & GoPay notifications accurately', () => {
    const jago = parseBankEmail({
      from: 'Bank Jago <no-reply@jago.com>',
      subject: 'Uang keluar dari Kantong Jago',
      body: `
        Pembayaran berhasil di TOKOPEDIA
        Jumlah: Rp 275.500
        Tanggal: 2026-12-20
      `,
    });
    expect(jago.isTransaction).toBe(true);
    expect(jago.detectedBank).toBe('Bank Jago');
    expect(jago.type).toBe('EXPENSE');
    expect(jago.amount).toBe('275500.00');
    expect(jago.categoryHint).toBe('Belanja Kebutuhan');

    const gopay = parseBankEmail({
      from: 'GoPay <no-reply@gopay.co.id>',
      subject: 'Cashback GoPay Berhasil Diterima!',
      body: `
        Cashback sebesar Rp 15.000 telah diterima di saldo GoPay Anda.
      `,
    });
    expect(gopay.isTransaction).toBe(true);
    expect(gopay.detectedBank).toBe('GoPay');
    expect(gopay.institutionType).toBe('EWALLET');
    expect(gopay.type).toBe('INCOME');
    expect(gopay.amount).toBe('15000.00');
  });

  it('rejects OTP and failed transaction emails cleanly', () => {
    const otp = parseBankEmail({
      from: 'BRI <noreply@bri.co.id>',
      subject: 'Kode OTP BRImo Anda',
      body: 'Jangan berikan kode OTP 482910 kepada siapa pun. Nominal Rp 500.000.',
    });
    expect(otp.isTransaction).toBe(false);

    const failed = parseBankEmail({
      from: 'BNI <noreply@bni.co.id>',
      subject: 'Transaksi Gagal Diproses',
      body: 'Transaksi Anda sebesar Rp 120.000 gagal diproses karena saldo tidak cukup.',
    });
    expect(failed.isTransaction).toBe(false);
  });

  it('parses multi-line HTML-table bank receipts without confusing admin fee or ending balance', () => {
    const res = parseBankEmail({
      from: 'BCA <bca@bca.co.id>',
      subject: 'Bukti Transaksi Transfer BI-FAST',
      body: `
        Status Transaksi Berhasil
        Nama Penerima
        WARUNG SATE SENAYAN
        Biaya Transaksi
        Rp 2.500,00
        Nominal
        Rp 185.000,00
        Saldo Akhir
        Rp 4.912.500,00
      `,
    });

    expect(res.isTransaction).toBe(true);
    expect(res.detectedBank).toBe('BCA');
    expect(res.type).toBe('EXPENSE');
    expect(res.amount).toBe('185000.00');
    expect(res.merchant).toContain('WARUNG SATE SENAYAN');
  });

  it('automatically detects SPBU / fuel station notifications as Transportasi', () => {
    const spbu = parseBankEmail({
      from: 'BCA <bca@bca.co.id>',
      subject: 'Notifikasi Transaksi Pembayaran QRIS Berhasil',
      body: `
        Transaksi QRIS Anda berhasil diproses.
        Tanggal: 29 Des 2026
        Nama Merchant: SPBU 34.12801 TEBET
        Nominal: Rp 150.000,00
      `,
    });

    expect(spbu.isTransaction).toBe(true);
    expect(spbu.detectedBank).toBe('BCA');
    expect(spbu.type).toBe('EXPENSE');
    expect(spbu.amount).toBe('150000.00');
    expect(spbu.categoryHint).toBe('Transportasi');

    const shell = parseBankEmail({
      from: "Livin' by Mandiri <noreply@bankmandiri.co.id>",
      subject: 'Transaksi Berhasil',
      body: 'Pembayaran di SHELL SUDIRMAN sebesar Rp 250.000 telah berhasil.',
    });
    expect(shell.isTransaction).toBe(true);
    expect(shell.categoryHint).toBe('Transportasi');
  });

  it('automatically detects warung makan, warteg, and burjo notifications as Makan & Minum', () => {
    const warteg = parseBankEmail({
      from: 'GoPay <no-reply@gojek.com>',
      subject: 'Pembayaran QRIS Berhasil',
      body: `
        Transaksi pembayaran QRIS berhasil.
        Merchant: WARTEG KHARISMA BAHARI
        Nominal: Rp 24.000
        Terima kasih telah menggunakan Gojek / GoPay.
      `,
    });
    expect(warteg.isTransaction).toBe(true);
    expect(warteg.categoryHint).toBe('Makan & Minum');

    const burjo = parseBankEmail({
      from: 'BCA <bca@bca.co.id>',
      subject: 'Notifikasi Pembayaran QRIS',
      body: 'Pembayaran QRIS di BURJO BORNEO sebesar Rp 18.000 berhasil diproses.',
    });
    expect(burjo.isTransaction).toBe(true);
    expect(burjo.categoryHint).toBe('Makan & Minum');

    const warung = parseBankEmail({
      from: 'BRI <noreply@bri.co.id>',
      subject: 'Transaksi BRImo Berhasil',
      body: 'Pembayaran di WARUNG MAKAN BU SITI senilai Rp 32.000 telah berhasil.',
    });
    expect(warung.isTransaction).toBe(true);
    expect(warung.categoryHint).toBe('Makan & Minum');
  });
});
