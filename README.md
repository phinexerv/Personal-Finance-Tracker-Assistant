# FinTrack Assistant

Aplikasi **Personal Finance Tracker & AI Assistant** berbahasa Indonesia yang tersedia sebagai **Web App responsif/PWA (Next.js)** dan **Mobile App (React Native / Expo)** dengan backend **NestJS + PostgreSQL (Prisma)**.

---

## Arsitektur Monorepo

```text
├── apps/
│   ├── api/            # NestJS REST API (/api/v1), Swagger (/api/docs), SSE AI Assistant
│   ├── web/            # Next.js App Router + Tailwind CSS + Recharts + PWA
│   └── mobile/         # React Native (Expo Router) + Biometric Lock + Camera OCR
├── packages/
│   ├── db/             # Skema PostgreSQL (Prisma ORM), migrasi, seed data Indonesia
│   ├── shared/         # Skema validasi Zod, utilitas uang presisi (decimal.js), design tokens
│   └── api-client/     # Typed REST + SSE client (auto refresh token) dipakai Web & Mobile
└── docker/
    └── docker-compose.yml
```

---

## Prasyarat

* **Node.js** >= 20 LTS
* **pnpm** >= 9 (`corepack enable && corepack prepare pnpm@9.15.4 --activate`)
* **Docker** (atau PostgreSQL 16 + Redis 7 lokal)

---

## Menjalankan Secara Lokal

```bash
# 1. Salin environment variable dan sesuaikan secret / API key AI (opsional)
cp .env.example .env

# 2. Pasang seluruh dependensi monorepo
pnpm install

# 3. Jalankan PostgreSQL 16 & Redis 7 via Docker
pnpm docker:up

# 4. Jalankan migrasi & seed demo user (demo@fintrack.id / Demo1234!)
pnpm db:migrate
pnpm db:seed

# 5. Jalankan API (port 4000) dan Web (port 3000)
pnpm --filter @fintrack/api dev
pnpm --filter @fintrack/web dev

# 6. (Opsional) Jalankan aplikasi Mobile (Expo)
pnpm --filter @fintrack/mobile dev
```

* **Web App:** `http://localhost:3000`
* **API Health:** `http://localhost:4000/api/v1/health`
* **Swagger / OpenAPI Docs:** `http://localhost:4000/api/docs`

### Mode AI Assistant
* Default `AI_PROVIDER=mock`: berjalan langsung tanpa API key eksternal (mendukung input natural Bahasa Indonesia, tanya jawab SQL, konfirmasi aksi, rencana 50/30/20, dan OCR fallback).
* Untuk produksi, ubah `.env`:
  * `AI_PROVIDER=gemini` + `GEMINI_API_KEY=...`
  * atau `AI_PROVIDER=openai` + `OPENAI_API_KEY=...`

---

## Pengujian & Verifikasi

```bash
pnpm db:validate
pnpm build
pnpm typecheck
pnpm test
pnpm --filter @fintrack/api test:cov
```

---

## Panduan Deployment (Docker / Vercel / Railway / VPS)

### 1. Full-Stack via Docker Compose (VPS)
```bash
docker compose -f docker/docker-compose.yml --profile prod up -d --build
```

### 2. Hybrid Cloud (Vercel + Railway/Render)
* **Web (`apps/web`):** Deploy ke **Vercel** dengan Root Directory `apps/web`, set env `NEXT_PUBLIC_API_URL=https://api.domainanda.com/api/v1`.
* **API (`apps/api`):** Deploy `apps/api/Dockerfile` ke **Railway / Fly.io / VPS**, hubungkan ke Managed PostgreSQL 16 & Redis, jalankan `pnpm --filter @fintrack/db db:migrate:deploy` pada release command.
* **Mobile (`apps/mobile`):** Build Android/iOS via Expo EAS (`eas build`) dengan `EXPO_PUBLIC_API_URL` mengarah ke API produksi.
