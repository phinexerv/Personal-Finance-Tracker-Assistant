import React from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Card } from '@/components/ui/primitives';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <p className="text-xs font-semibold text-primary">Finance Fleur</p>
              <h1 className="ios-title text-xl">Kebijakan Privasi</h1>
            </div>
          </div>
          <Link href="/login" className="text-xs font-semibold text-primary hover:underline">
            ← Kembali ke Masuk
          </Link>
        </div>

        <Card className="space-y-4 text-sm leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--text-primary)]">Finance Fleur</strong> menghormati
            privasi dan keamanan data keuangan pribadi Anda sesuai prinsip perlindungan data pribadi
            (UU PDP).
          </p>
          <div>
            <h2 className="ios-title text-base text-[var(--text-primary)] mb-1">
              1. Data yang Dikumpulkan
            </h2>
            <p>
              Kami hanya menyimpan informasi yang Anda berikan saat mendaftar atau menggunakan
              layanan: nama, email, foto profil, catatan dompet/rekening, transaksi, anggaran,
              target tabungan, dan kredensial publik biometrik (Passkey). Kami tidak pernah
              menyimpan sidik jari mentah Anda — data biometrik tetap tersimpan aman di perangkat
              Anda.
            </p>
          </div>
          <div>
            <h2 className="ios-title text-base text-[var(--text-primary)] mb-1">
              2. Login Google, Facebook &amp; OTP Email
            </h2>
            <p>
              Jika Anda memilih masuk menggunakan Google atau Facebook, kami hanya mengakses nama,
              alamat email, dan foto profil dasar untuk membuat atau menghubungkan akun Anda.
            </p>
          </div>
          <div>
            <h2 className="ios-title text-base text-[var(--text-primary)] mb-1">
              3. Kontrol &amp; Penghapusan Data
            </h2>
            <p>
              Anda dapat mengekspor seluruh data pribadi Anda (JSON/PDF) atau menghapus akun beserta
              seluruh datanya secara permanen kapan saja melalui menu{' '}
              <strong className="text-[var(--text-primary)]">Pengaturan</strong>.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
