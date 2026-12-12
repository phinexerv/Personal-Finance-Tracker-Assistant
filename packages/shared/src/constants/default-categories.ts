export interface DefaultCategorySeed {
  name: string;
  type: 'INCOME' | 'EXPENSE';
  icon: string;
  color: string;
  sortOrder: number;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = [
  // Pengeluaran (EXPENSE)
  { name: 'Makan & Minum', type: 'EXPENSE', icon: 'utensils', color: '#EA580C', sortOrder: 1 },
  { name: 'Transportasi', type: 'EXPENSE', icon: 'car', color: '#2563EB', sortOrder: 2 },
  { name: 'Tagihan & Utilitas', type: 'EXPENSE', icon: 'zap', color: '#D97706', sortOrder: 3 },
  { name: 'Tempat Tinggal', type: 'EXPENSE', icon: 'home', color: '#0F766E', sortOrder: 4 },
  { name: 'Belanja Kebutuhan', type: 'EXPENSE', icon: 'shopping-bag', color: '#9333EA', sortOrder: 5 },
  { name: 'Hiburan & Langganan', type: 'EXPENSE', icon: 'film', color: '#DB2777', sortOrder: 6 },
  { name: 'Kesehatan', type: 'EXPENSE', icon: 'heart-pulse', color: '#DC2626', sortOrder: 7 },
  { name: 'Pendidikan', type: 'EXPENSE', icon: 'graduation-cap', color: '#0284C7', sortOrder: 8 },
  { name: 'Keluarga & Sosial', type: 'EXPENSE', icon: 'users', color: '#059669', sortOrder: 9 },
  { name: 'Cicilan & Utang', type: 'EXPENSE', icon: 'credit-card', color: '#B91C1C', sortOrder: 10 },
  { name: 'Pengeluaran Lainnya', type: 'EXPENSE', icon: 'ellipsis', color: '#64748B', sortOrder: 11 },

  // Pemasukan (INCOME)
  { name: 'Gaji', type: 'INCOME', icon: 'briefcase', color: '#16A34A', sortOrder: 1 },
  { name: 'Freelance & Proyek', type: 'INCOME', icon: 'laptop', color: '#0D9488', sortOrder: 2 },
  { name: 'Bonus & THR', type: 'INCOME', icon: 'gift', color: '#65A30D', sortOrder: 3 },
  { name: 'Investasi & Dividen', type: 'INCOME', icon: 'trending-up', color: '#2563EB', sortOrder: 4 },
  { name: 'Cashback & Refund', type: 'INCOME', icon: 'rotate-ccw', color: '#0891B2', sortOrder: 5 },
  { name: 'Pemasukan Lainnya', type: 'INCOME', icon: 'plus-circle', color: '#64748B', sortOrder: 6 },
] as const;

export const SUPPORTED_CURRENCIES = ['IDR', 'USD', 'SGD', 'EUR', 'MYR', 'JPY', 'AUD'] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];
