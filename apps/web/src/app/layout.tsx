import type { Metadata, Viewport } from 'next';
import { AppProviders } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'FinTrack Assistant — Personal Finance Tracker AI',
  description:
    'Catat pemasukan dan pengeluaran, atur anggaran, lacak target tabungan, dan dapatkan insight keuangan via chat AI Bahasa Indonesia.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#0F766E',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
