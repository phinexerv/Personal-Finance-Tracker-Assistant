'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, KeyRound, Mail, ShieldCheck, X } from 'lucide-react';
import {
  IMAP_PROVIDER_PRESETS,
  type ConnectImapEmailAccountInput,
} from '@fintrack/shared';
import { Button } from '@/components/ui/primitives';

interface WalletOption {
  id: string;
  name: string;
  currency: string;
  institutionName?: string | null;
}

export function ConnectEmailModal({
  open,
  loginEmail,
  prefillEmail,
  prefillLabel,
  gmailOAuthEnabled,
  wallets,
  onClose,
  onConnectImap,
  onConnectGmailOAuth,
}: {
  open: boolean;
  loginEmail?: string | null;
  prefillEmail?: string | null;
  prefillLabel?: string | null;
  gmailOAuthEnabled: boolean;
  wallets: WalletOption[];
  onClose: () => void;
  onConnectImap: (input: ConnectImapEmailAccountInput) => Promise<void>;
  onConnectGmailOAuth: (label: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<'imap' | 'gmail_oauth'>('imap');
  const [provider, setProvider] = useState<ConnectImapEmailAccountInput['provider']>('IMAP_GMAIL');
  const [email, setEmail] = useState('');
  const [label, setLabel] = useState('Email m-Banking');
  const [imapHost, setImapHost] = useState('imap.gmail.com');
  const [imapPort, setImapPort] = useState(993);
  const [appPassword, setAppPassword] = useState('');
  const [defaultAccountId, setDefaultAccountId] = useState('');
  const [autoImport, setAutoImport] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('imap');
    const targetEmail = prefillEmail || '';
    const isOutlook = /@(outlook|hotmail|live)\./i.test(targetEmail);
    const isYahoo = /@yahoo\./i.test(targetEmail);
    const isIcloud = /@(icloud|me)\./i.test(targetEmail);
    const nextProvider = isOutlook
      ? 'IMAP_OUTLOOK'
      : isYahoo
        ? 'IMAP_YAHOO'
        : isIcloud
          ? 'IMAP_ICLOUD'
          : 'IMAP_GMAIL';
    const preset = IMAP_PROVIDER_PRESETS.find((p) => p.provider === nextProvider);
    setProvider(nextProvider);
    setEmail(targetEmail);
    setLabel(prefillLabel || (targetEmail === loginEmail ? 'Email Login Utama' : 'Email m-Banking'));
    setImapHost(preset?.imapHost || 'imap.gmail.com');
    setImapPort(preset?.imapPort || 993);
    setAppPassword('');
    setDefaultAccountId('');
    setAutoImport(true);
  }, [open, prefillEmail, prefillLabel, loginEmail]);

  if (!open) return null;

  const activePreset =
    IMAP_PROVIDER_PRESETS.find((p) => p.provider === provider) ?? IMAP_PROVIDER_PRESETS[0];

  function handleSelectPreset(nextProvider: ConnectImapEmailAccountInput['provider']) {
    setProvider(nextProvider);
    const preset = IMAP_PROVIDER_PRESETS.find((p) => p.provider === nextProvider);
    if (preset) {
      if (preset.imapHost) setImapHost(preset.imapHost);
      setImapPort(preset.imapPort);
    }
  }

  async function handleSubmitImap(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !appPassword.trim() || !imapHost.trim()) return;
    setSubmitting(true);
    try {
      await onConnectImap({
        email: email.trim(),
        label: label.trim() || `Email (${email.trim()})`,
        provider,
        imapHost: imapHost.trim(),
        imapPort,
        imapSecure: true,
        appPassword: appPassword.replace(/\s+/g, ''),
        defaultAccountId: defaultAccountId || null,
        autoImport,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartGmailOAuth() {
    setSubmitting(true);
    try {
      await onConnectGmailOAuth(label.trim() || 'Gmail m-Banking');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tambah Akun Email m-Banking"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ios-glass-strong ui-fade-up w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-[30px] sm:rounded-[30px] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="ios-title text-lg sm:text-xl">Tambah Akun Email m-Banking</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Bisa memakai alamat email yang <strong>berbeda</strong> dari email login Finance Fleur
              {loginEmail ? ` (${loginEmail})` : ''}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="ios-glass-pill rounded-full p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Security Assurance */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-income/30 bg-income/10 px-3.5 py-2.5 text-xs">
          <ShieldCheck className="h-4 w-4 text-income shrink-0 mt-0.5" />
          <span className="text-[var(--text-primary)] leading-relaxed">
            Akses bersifat <strong>baca-saja (read-only)</strong> khusus notifikasi transaksi bank
            &amp; e-wallet. Kredensial disimpan terenkripsi AES-256-GCM dan dapat diputuskan kapan
            saja.
          </span>
        </div>

        {/* Mode Switcher */}
        <div className="ios-glass-pill grid grid-cols-2 rounded-full p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('imap')}
            className={`rounded-full py-2 transition-colors ${
              mode === 'imap'
                ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            IMAP / App Password (Semua Email)
          </button>
          <button
            type="button"
            onClick={() => setMode('gmail_oauth')}
            className={`rounded-full py-2 transition-colors ${
              mode === 'gmail_oauth'
                ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Gmail 1-Klik (OAuth)
          </button>
        </div>

        {mode === 'gmail_oauth' ? (
          <div className="space-y-4 py-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Label Akun Email
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Mis. Gmail Khusus m-Banking BCA"
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>

            {gmailOAuthEnabled ? (
              <div className="space-y-3">
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Anda akan diarahkan ke halaman pemilihan akun Google. Anda bebas memilih akun
                  Gmail lain yang digunakan untuk menerima email notifikasi m-Banking.
                </p>
                <Button
                  type="button"
                  variant="indigo"
                  size="lg"
                  className="w-full"
                  disabled={submitting}
                  onClick={() => void handleStartGmailOAuth()}
                >
                  <ExternalLink className="h-4 w-4" />
                  {submitting ? 'Mengalihkan ke Google...' : 'Pilih Akun Gmail Sekarang'}
                </Button>
              </div>
            ) : (
              <div className="rounded-2xl border border-warning/35 bg-warning/10 p-3.5 space-y-2 text-xs">
                <p className="font-bold text-warning">Gmail 1-Klik belum aktif di server</p>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  Gunakan tab <strong>IMAP / App Password</strong> di sebelah kiri — langsung bisa
                  menghubungkan akun Gmail m-Banking terpisah (cukup pakai 16-digit App Password
                  Google), Outlook, Yahoo, iCloud, maupun email kantor.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setMode('imap')}
                >
                  Pindah ke IMAP / App Password
                </Button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmitImap} className="space-y-3.5">
            {/* Provider Presets */}
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Pilih Layanan Email m-Banking Anda
              </label>
              <div className="flex flex-wrap gap-1.5">
                {IMAP_PROVIDER_PRESETS.map((p) => (
                  <button
                    key={p.provider}
                    type="button"
                    onClick={() => handleSelectPreset(p.provider)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      provider === p.provider
                        ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                        : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {p.label.split(' (')[0]}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                💡 {activePreset.guide}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                  <Mail className="h-3.5 w-3.5" />
                  Alamat Email m-Banking *
                </label>
                <input
                  type="email"
                  required
                  placeholder="mis. mbanking.saya@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Label Akun *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Mis. Email BCA & Mandiri"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                <KeyRound className="h-3.5 w-3.5" />
                App Password (16 karakter untuk Gmail/Outlook/Yahoo) *
              </label>
              <input
                type="password"
                required
                placeholder="xxxx xxxx xxxx xxxx"
                value={appPassword}
                onChange={(e) => setAppPassword(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Host IMAP
                </label>
                <input
                  type="text"
                  required
                  value={imapHost}
                  onChange={(e) => setImapHost(e.target.value)}
                  placeholder="imap.gmail.com"
                  className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Port SSL
                </label>
                <input
                  type="number"
                  required
                  value={imapPort}
                  onChange={(e) => setImapPort(Number(e.target.value) || 993)}
                  className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Dompet Cadangan (jika bank tidak cocok otomatis)
              </label>
              <select
                value={defaultAccountId}
                onChange={(e) => setDefaultAccountId(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2.5 text-sm"
              >
                <option value="">Otomatis cocokkan berdasarkan nama Bank</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.institutionName ? `(${w.institutionName})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={autoImport}
                onChange={(e) => setAutoImport(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#2528D0]"
              />
              <span>
                <strong>Catat otomatis saat sinkronisasi</strong> — jika nonaktif, transaksi akan
                masuk ke antrean review dulu agar Anda bisa cek sebelum dicatat ke dompet.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={onClose}>
                Batal
              </Button>
              <Button type="submit" variant="indigo" disabled={submitting}>
                {submitting ? 'Memverifikasi Koneksi...' : 'Hubungkan Akun Email'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
