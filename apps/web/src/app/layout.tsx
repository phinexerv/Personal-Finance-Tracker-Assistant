import type { Metadata, Viewport } from 'next';
import { AppProviders } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'Finance Fleur — Personal Finance Tracker',
  description:
    'Catat pemasukan dan pengeluaran, kelola rekening bank & e-wallet, atur anggaran, dan pantau target tabungan Anda.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon-192.png',
    apple: '/icon-192.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#F1F3F9',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="font-sans antialiased selection:bg-primary/20 selection:text-primary">
        <div className="ios-backdrop" aria-hidden="true">
          <div className="ios-orb ios-orb-1" />
          <div className="ios-orb ios-orb-2" />
          <div className="ios-orb ios-orb-3" />
          <div className="ios-orb ios-orb-4" />
        </div>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
