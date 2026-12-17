export type CalculatorId =
  | 'currency-converter'
  | 'split-bill'
  | 'compound-interest'
  | 'emergency-fund'
  | 'kpr'
  | 'debt-payoff'
  | 'inflation'
  | 'zakat'
  | 'fire';

export interface CalculatorMeta {
  id: CalculatorId;
  title: string;
  shortTitle: string;
  badge: string;
  category: 'harian' | 'investasi' | 'utang' | 'perencanaan';
  description: string;
  features: string[];
  accentBg: string;
  badgeClass: string;
  iconClass: string;
}

export const CALCULATOR_CATALOG: CalculatorMeta[] = [
  {
    id: 'currency-converter',
    title: 'Konversi Mata Uang Live (IDR & Dunia)',
    shortTitle: 'Konversi Kurs',
    badge: 'Kurs Live & Tren',
    category: 'harian',
    description:
      'Konversi IDR ke 24 mata uang negara lain (USD, SGD, MYR, EUR, JPY, SAR, dll.) dengan kurs pasar otomatis terbaru & grafik tren kenaikan/penurunan bulanan.',
    features: ['Auto-Update Kurs Pasar', '24 Mata Uang Dunia', 'Grafik Tren 1–12 Bulan'],
    accentBg: 'from-sky-500/18 via-blue-500/8 to-transparent',
    badgeClass:
      'border-sky-400/40 bg-sky-500/12 text-sky-700 dark:text-sky-300',
    iconClass:
      'border-sky-400/35 bg-sky-500/12 text-sky-600 dark:text-sky-300',
  },
  {
    id: 'split-bill',
    title: 'Kalkulator Split Bill & Pajak Resto',
    shortTitle: 'Split Bill',
    badge: 'Viral & Populer',
    category: 'harian',
    description:
      'Bagi tagihan makan bersama teman dengan adil. Hitung PB1 10%, service charge resto, bagi rata atau per menu, dan salin rincian rapi ke WhatsApp.',
    features: ['Itemized / Bagi Rata', 'Pajak Resto (PB1) & Service', 'Salin ke WhatsApp'],
    accentBg: 'from-blue-500/16 via-indigo-500/6 to-transparent',
    badgeClass:
      'border-amber-400/40 bg-amber-500/12 text-amber-600 dark:text-amber-300',
    iconClass:
      'border-blue-400/35 bg-blue-500/12 text-blue-600 dark:text-sky-300',
  },
  {
    id: 'compound-interest',
    title: 'Kalkulator Compound Interest (Bunga Berbunga)',
    shortTitle: 'Compound Interest',
    badge: 'Investasi & FIRE',
    category: 'investasi',
    description:
      'Simulasikan efek bunga berbunga (compound interest) untuk investasi rutin bulanan saham, reksadana, atau obligasi dengan grafik visual interaktif.',
    features: ['Simulasi Rutin Bulanan', 'Grafik Visual Interaktif', 'Tabel Saldo per Tahun'],
    accentBg: 'from-emerald-500/16 via-teal-500/6 to-transparent',
    badgeClass:
      'border-emerald-400/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    iconClass:
      'border-emerald-400/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
  },
  {
    id: 'emergency-fund',
    title: 'Kalkulator Dana Darurat Ideal',
    shortTitle: 'Dana Darurat',
    badge: 'Pondasi Keuangan',
    category: 'perencanaan',
    description:
      'Ketahui berapa dana darurat idealmu berdasarkan profil tanggungan, stabilitas pekerjaan, dan cicilan bulanan lengkap dengan saran alokasi instrumen likuid.',
    features: [
      'Target 3x / 6x / 12x Pengeluaran',
      'Saran Alokasi Likuid',
      'Simulasi Waktu Menabung',
      'Tautkan ke Target Finance Fleur',
    ],
    accentBg: 'from-indigo-500/16 via-blue-500/6 to-transparent',
    badgeClass:
      'border-indigo-400/40 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
    iconClass:
      'border-indigo-400/35 bg-indigo-500/12 text-indigo-600 dark:text-indigo-300',
  },
  {
    id: 'kpr',
    title: 'Kalkulator Cicilan KPR & Amortisasi',
    shortTitle: 'Kalkulator KPR',
    badge: 'Properti & Utang',
    category: 'utang',
    description:
      'Hitung estimasi angsuran bulanan KPR bank, skenario bunga fixed vs floating, serta grafik dan tabel amortisasi pokok vs bunga pinjaman rumah.',
    features: ['Bunga Fixed vs Floating', 'Grafik Pokok vs Bunga', 'Tabel Amortisasi Tahunan'],
    accentBg: 'from-violet-500/16 via-purple-500/6 to-transparent',
    badgeClass:
      'border-violet-400/40 bg-violet-500/12 text-violet-700 dark:text-violet-300',
    iconClass:
      'border-violet-400/35 bg-violet-500/12 text-violet-600 dark:text-violet-300',
  },
  {
    id: 'debt-payoff',
    title: 'Kalkulator Pelunasan Utang (Snowball vs Avalanche)',
    shortTitle: 'Pelunasan Utang',
    badge: 'Strategi Bebas Utang',
    category: 'utang',
    description:
      'Bandingkan strategi pelunasan utang kartu kredit, paylater, atau cicilan dengan metode Avalanche (bunga terbesar) vs Snowball (saldo terkecil).',
    features: ['Snowball vs Avalanche', 'Multi Utang & Paylater', 'Hemat Bunga & Waktu'],
    accentBg: 'from-rose-500/16 via-pink-500/6 to-transparent',
    badgeClass:
      'border-rose-400/40 bg-rose-500/12 text-rose-700 dark:text-rose-300',
    iconClass:
      'border-rose-400/35 bg-rose-500/12 text-rose-600 dark:text-rose-300',
  },
  {
    id: 'inflation',
    title: 'Kalkulator Dampak Inflasi Nilai Uang',
    shortTitle: 'Dampak Inflasi',
    badge: 'Daya Beli & Investasi',
    category: 'investasi',
    description:
      'Hitung berapa daya beli uangmu di masa depan setelah tergerus inflasi tahunan, dan berapa nominal yang harus dikumpulkan untuk mempertahankan nilainya.',
    features: ['Daya Beli Masa Depan', 'Target Nominal Setara', 'Grafik Proyeksi Inflasi'],
    accentBg: 'from-cyan-500/16 via-sky-500/6 to-transparent',
    badgeClass:
      'border-cyan-400/40 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
    iconClass:
      'border-cyan-400/35 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300',
  },
  {
    id: 'zakat',
    title: 'Kalkulator Zakat Penghasilan & Maal',
    shortTitle: 'Kalkulator Zakat',
    badge: 'Kewajiban & Berbagi',
    category: 'perencanaan',
    description:
      'Hitung zakat penghasilan bulanan dan zakat maal (simpanan, emas, investasi) otomatis dengan acuan nisab 85 gram emas dan tarif 2,5%.',
    features: ['Zakat Profesi 2,5%', 'Zakat Maal / Simpanan', 'Cek Nisab 85g Emas'],
    accentBg: 'from-teal-500/16 via-emerald-500/6 to-transparent',
    badgeClass:
      'border-teal-400/40 bg-teal-500/12 text-teal-700 dark:text-teal-300',
    iconClass:
      'border-teal-400/35 bg-teal-500/12 text-teal-600 dark:text-teal-300',
  },
  {
    id: 'fire',
    title: 'Kalkulator FIRE (Pensiun Dini)',
    shortTitle: 'Kalkulator FIRE',
    badge: 'Kebebasan Finansial',
    category: 'investasi',
    description:
      'Hitung angka kebebasan finansial (FIRE Number) dengan aturan 4% withdrawal, estimasi usia pensiun dini, serta perbandingan Lean, Regular, dan Fat FIRE.',
    features: ['4% Safe Withdrawal Rule', 'Proyeksi Usia Pensiun', 'Tautkan ke Target Finance Fleur'],
    accentBg: 'from-amber-500/16 via-orange-500/6 to-transparent',
    badgeClass:
      'border-orange-400/40 bg-orange-500/12 text-orange-700 dark:text-orange-300',
    iconClass:
      'border-orange-400/35 bg-orange-500/12 text-orange-600 dark:text-orange-300',
  },
];
