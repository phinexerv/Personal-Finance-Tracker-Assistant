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
  themeColor: '#05184C',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className="dark" suppressHydrationWarning>
      <body className="font-sans antialiased selection:bg-primary/30 selection:text-white">
        <div className="p3-backdrop" aria-hidden="true" />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
