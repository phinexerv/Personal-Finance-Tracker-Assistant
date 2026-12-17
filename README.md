# Finance Fleur — Personal Finance Tracker

Aplikasi **Personal Finance Tracker & Financial Suite** berbahasa Indonesia dengan desain **iOS Pearl Glassmorphism**, tersedia sebagai **Web App & PWA installable (Next.js)** dan **Mobile App (React Native / Expo)** yang terhubung ke backend **NestJS + PostgreSQL / Supabase (Prisma)**.

- **Web App Live:** https://personal-finance-tracker-assistant.vercel.app
- **API Live:** https://fintrack-api-zeta.vercel.app/api/v1/health

---

## Fitur Utama

- **Dompet, 118 Bank Indonesia & 38 E-Wallet:** Tambah, hapus, transfer antar dompet, dan ubah saldo langsung (*reconciliation*).
- **Dashboard & Grafik Adaptif (1–12 Bulan):** Total saldo, skor keuangan, arus kas bersih, dan grafik tren dinamis.
- **Target Tabungan Fleksibel (1–24 Bulan):** Edit nominal/saldo/tenggat kapan saja dengan saran setoran harian, mingguan, dan bulanan.
- **Tracker & Visualisasi Langganan (`/subscriptions`):** Mode *Bubbles*, *Swarm*, dan *Grid* untuk memantau biaya langganan bulanan & proyeksi tahunan.
- **Hub Kalkulator Keuangan (`/calculators`) & Konversi Kurs Live (`/currency`):**
  - Konversi 24 mata uang dunia (auto-update kurs pasar & grafik tren 1–12 bulan)
  - Split Bill & Pajak Resto (PB1 + Service Charge + Salin WhatsApp)
  - Compound Interest, Dana Darurat Ideal, Cicilan KPR & Amortisasi, Pelunasan Utang (*Snowball vs Avalanche*), Inflasi, Zakat, dan FIRE
- **Laporan PDF Minimalis & Ekspor CSV (`/reports`):** Laporan PDF bergaya bento & *hairline table* dengan ringkasan saldo, dompet, kategori, target tabungan, dan rincian transaksi.
- **Keamanan & Privasi:** Login Email + Password, OTP 6 Digit Email, Google OAuth, Facebook OAuth hook, **Biometrik Sidik Jari / Face ID (WebAuthn Passkey)**, dan **Mode Sembunyikan Saldo**.
- **Format `Rp.` Standar Indonesia & PWA:** Pemisah ribuan `.` dan desimal `,` otomatis serta opsi **Install Aplikasi** di Pengaturan (`/settings`).

---

## Arsitektur Monorepo

```text
├── apps/
│   ├── api/            # NestJS REST API (/api/v1), PDFKit Statement Builder, Swagger (/api/docs)
│   ├── web/            # Next.js App Router + Tailwind CSS + Recharts + PWA (sw.js)
│   └── mobile/         # React Native (Expo Router) + Biometric Lock
├── packages/
│   ├── db/             # Skema PostgreSQL (Prisma ORM), migrasi, seed data Indonesia
│   ├── shared/         # Skema validasi Zod, utilitas Rupiah (decimal.js), 118 Bank & 38 E-Wallet
│   └── api-client/     # Typed REST client (auto refresh JWT, WebAuthn, OTP, OAuth)
└── docker/
    └── docker-compose.yml
```

---

## Menjalankan Secara Lokal

```bash
# 1. Salin environment variable dan sesuaikan konfigurasi database / OAuth
cp .env.example .env

# 2. Pasang seluruh dependensi monorepo
pnpm install

# 3. Jalankan PostgreSQL 16 & Redis 7 via Docker
pnpm docker:up

# 4. Jalankan migrasi & seed data awal
pnpm db:migrate
pnpm db:seed

# 5. Jalankan API (port 4000) dan Web (port 3000)
pnpm --filter @fintrack/api dev
pnpm --filter @fintrack/web dev
```

---

## Pengujian & Verifikasi

```bash
pnpm db:validate
pnpm build
pnpm typecheck
pnpm test
```
