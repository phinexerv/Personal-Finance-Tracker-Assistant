import type { Metadata, Viewport } from 'next';
import { AppProviders } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'Finance Fleur — Personal Finance Tracker',
  description:
    'Catat pemasukan dan pengeluaran, kelola rekening bank & e-wallet, atur anggaran, dan pantau target tabungan Anda.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Finance Fleur',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: '/icon-192.png',
    apple: '/icon-192.png',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F1F3F9' },
    { media: '(prefers-color-scheme: dark)', color: '#070912' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('fintrack_theme_v2');var isDark=t==='dark';document.documentElement.classList.toggle('dark',isDark);var m=document.querySelector('meta[name="theme-color"]');if(m){m.setAttribute('content',isDark?'#070912':'#F1F3F9');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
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
