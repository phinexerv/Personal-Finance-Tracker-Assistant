'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react';
import type { ReceiptScanResultDto } from '@fintrack/api-client';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

interface AccountOption {
  id: string;
  name: string;
  currency: string;
}

interface CategoryOption {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  color: string;
}

interface EditableReceiptItem {
  id: string;
  name: string;
  quantity: number;
  total: number;
}

const MAX_UPLOAD_DIMENSION = 1600;

/**
 * Kompres & resize foto nota dari kamera HP (sering 5-12 MB) ke max 1600px JPEG
 * agar cepat diunggah dan selalu di bawah batas payload serverless (4.5 MB).
 */
async function compressReceiptImage(file: File): Promise<File> {
  if (file.size <= 900 * 1024 && file.type === 'image/jpeg') return file;
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read_failed'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onerror = () => reject(new Error('decode_failed'));
      el.onload = () => resolve(el);
      el.src = dataUrl;
    });

    const ratio = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85),
    );
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'nota';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function buildReceiptNote(
  items: EditableReceiptItem[],
  receipt: ReceiptScanResultDto['receipt'],
): string {
  const head = `Scan nota${receipt.receiptNumber ? ` #${receipt.receiptNumber}` : ''}`;
  const validItems = items.filter((i) => i.name.trim() || i.total > 0);
  if (validItems.length === 0) return head;
  const currency = receipt.currency || 'IDR';
  const lines = validItems.map(
    (i) =>
      `${i.name.trim() || 'Item'}${i.quantity > 1 ? ` x${i.quantity}` : ''} (${formatCurrency(i.total, currency)})`,
  );
  const extras: string[] = [];
  if (receipt.discount) extras.push(`Diskon -${formatCurrency(receipt.discount, currency)}`);
  if (receipt.tax) extras.push(`Pajak ${formatCurrency(receipt.tax, currency)}`);
  if (receipt.serviceCharge) {
    extras.push(`Service ${formatCurrency(receipt.serviceCharge, currency)}`);
  }
  return `${head} • ${validItems.length} item: ${lines.join(', ')}${extras.length ? ` • ${extras.join(', ')}` : ''}`.slice(
    0,
    1000,
  );
}

export function ReceiptScannerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { toast, triggerRefresh } = useAppContext();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [result, setResult] = useState<ReceiptScanResultDto | null>(null);
  const [showItems, setShowItems] = useState(true);
  const [editingItems, setEditingItems] = useState(false);
  const [editableItems, setEditableItems] = useState<EditableReceiptItem[]>([]);

  // Editable confirmation form state
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    Promise.all([apiClient.getAccounts(), apiClient.getCategories('EXPENSE')])
      .then(([accRes, catRes]) => {
        const accs = accRes.accounts as unknown as AccountOption[];
        const cats = catRes as unknown as CategoryOption[];
        setAccounts(accs);
        setCategories(cats);
      })
      .catch(() => undefined);
  }, [open]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  function resetScan() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setResult(null);
    setEditableItems([]);
    setEditingItems(false);
    setAmount('');
    setMerchant('');
    setNote('');
    setShowItems(true);
  }

  function handleClose() {
    resetScan();
    onClose();
  }

  function syncItemsToTotalAndNote(
    nextItems: EditableReceiptItem[],
    scanResult: ReceiptScanResultDto,
  ) {
    setEditableItems(nextItems);
    const itemsSum = nextItems.reduce((sum, item) => sum + Math.max(0, Number(item.total) || 0), 0);
    const computedTotal = Math.max(
      0,
      Math.round(
        itemsSum +
          (scanResult.receipt.tax ?? 0) +
          (scanResult.receipt.serviceCharge ?? 0) -
          (scanResult.receipt.discount ?? 0) +
          (scanResult.receipt.rounding ?? 0),
      ),
    );
    if (nextItems.length > 0) {
      setAmount(String(computedTotal));
    }
    setNote(buildReceiptNote(nextItems, scanResult.receipt));
  }

  function handleUpdateItem(
    id: string,
    patch: Partial<Pick<EditableReceiptItem, 'name' | 'quantity' | 'total'>>,
  ) {
    if (!result) return;
    const next = editableItems.map((item) => (item.id === id ? { ...item, ...patch } : item));
    syncItemsToTotalAndNote(next, result);
  }

  function handleDeleteItem(id: string) {
    if (!result) return;
    const next = editableItems.filter((item) => item.id !== id);
    syncItemsToTotalAndNote(next, result);
  }

  function handleAddItem() {
    if (!result) return;
    const next: EditableReceiptItem[] = [
      ...editableItems,
      {
        id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        quantity: 1,
        total: 0,
      },
    ];
    setShowItems(true);
    setEditingItems(true);
    syncItemsToTotalAndNote(next, result);
  }

  async function processFile(rawFile: File) {
    if (!rawFile.type.startsWith('image/')) {
      toast('Silakan pilih file gambar foto nota (JPG, PNG, WEBP, atau HEIC).', 'error');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const localUrl = URL.createObjectURL(rawFile);
    setPreviewUrl(localUrl);
    setResult(null);
    setEditableItems([]);
    setEditingItems(false);
    setScanning(true);

    try {
      const prepared = await compressReceiptImage(rawFile);
      const fd = new FormData();
      fd.append('file', prepared, prepared.name);

      const scanRes = await apiClient.scanReceipt(fd);
      setResult(scanRes);

      const initialItems: EditableReceiptItem[] = scanRes.receipt.items.map((item, idx) => ({
        id: `item-${idx}-${Date.now()}`,
        name: item.name,
        quantity: Math.max(1, Math.round(item.quantity || 1)),
        total: Math.max(0, Math.round(item.total || 0)),
      }));
      setEditableItems(initialItems);

      setAmount(
        scanRes.suggestion.amount
          ? String(Math.round(Number(scanRes.suggestion.amount)))
          : '',
      );
      setDate(scanRes.suggestion.date);
      setMerchant(scanRes.suggestion.merchant);
      setNote(buildReceiptNote(initialItems, scanRes.receipt));
      setCategoryId(scanRes.suggestion.categoryId ?? categories[0]?.id ?? '');
      setAccountId(scanRes.suggestion.accountId ?? accounts[0]?.id ?? '');

      if (scanRes.agent.mode === 'demo') {
        toast('Scan selesai (Mode Demo)', 'info');
      } else {
        toast(`Nota ${scanRes.receipt.merchant} berhasil dibaca`, 'success');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memindai nota', 'error');
      setResult(null);
    } finally {
      setScanning(false);
    }
  }

  function onFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void processFile(file);
  }

  async function handleConfirmSave(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || Number(amount) <= 0 || !accountId || !categoryId) {
      toast('Nominal, dompet, dan kategori wajib diisi', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiClient.confirmScannedReceipt({
        accountId,
        categoryId,
        type: 'EXPENSE',
        amount,
        currency: result?.suggestion.currency || 'IDR',
        exchangeRate: '1',
        date: new Date(`${date}T12:00:00Z`),
        merchant: merchant.trim() || undefined,
        note: note.trim() || undefined,
      });
      toast('Transaksi dari scan nota berhasil disimpan!', 'success');
      triggerRefresh();
      handleClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi', 'error');
    } finally {
      setSaving(false);
    }
  }

  const confidencePct = result ? Math.round(result.receipt.confidence * 100) : 0;
  const currencyCode = result?.receipt.currency || 'IDR';
  const editableItemsSum = editableItems.reduce(
    (sum, item) => sum + Math.max(0, Number(item.total) || 0),
    0,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Nota Belanja"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-[30px] sm:rounded-[28px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/15 dark:bg-[#0F1426]"
      >
        {/* Mobile grab handle */}
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/25 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2528D0] to-[#7C3AED] text-white shadow-sm">
              <ScanLine className="h-4 w-4" />
            </span>
            <div>
              <h2 className="ios-title text-base sm:text-lg leading-tight">Scan Nota Belanja</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Baca item, total, kategori &amp; dompet secara otomatis
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup scanner"
            className="rounded-full p-2 text-[var(--text-secondary)] hover:bg-slate-100 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={onFileInputChange}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onFileInputChange}
        />

        {/* STATE 1: Upload / Camera Picker */}
        {!scanning && !result && (
          <div className="mt-4 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void processFile(file);
              }}
              className={`rounded-3xl border-2 border-dashed p-6 text-center transition-colors ${
                dragActive
                  ? 'border-primary bg-primary/10'
                  : 'border-slate-300 bg-slate-50 dark:border-white/15 dark:bg-[#151B32]'
              }`}
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <ReceiptText className="h-7 w-7" />
              </div>
              <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                Foto atau unggah struk belanja Anda
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Mendukung struk minimarket, restoran, SPBU, apotek, QRIS, hingga invoice (JPG, PNG, WEBP, HEIC)
              </p>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="indigo"
                  size="lg"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera className="h-4 w-4" />
                  Ambil Foto Kamera
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => galleryInputRef.current?.click()}
                >
                  <ImagePlus className="h-4 w-4" />
                  Pilih dari Galeri
                </Button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-[var(--text-secondary)] dark:border-white/10 dark:bg-[#151B32]">
              <p className="font-semibold text-[var(--text-primary)] mb-1">
                Tips agar hasil scan makin akurat:
              </p>
              <ul className="space-y-1 list-disc pl-4">
                <li>Pastikan seluruh nota (nama toko, daftar item, dan total) terlihat jelas.</li>
                <li>Anda tetap dapat mengubah rincian item, nominal, kategori, dan dompet sebelum menyimpan.</li>
              </ul>
            </div>
          </div>
        )}

        {/* STATE 2: Scanning Progress */}
        {scanning && (
          <div className="mt-5 py-6 text-center space-y-4">
            {previewUrl && (
              <div className="mx-auto relative h-44 w-36 overflow-hidden rounded-2xl border border-slate-200 dark:border-white/15 shadow-md">
                <img src={previewUrl} alt="Nota yang dipindai" className="h-full w-full object-cover" />
                <div className="absolute inset-0 bg-primary/15 flex items-center justify-center backdrop-blur-[1px]">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              </div>
            )}
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Sedang membaca nota...
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Membaca rincian item, total, kategori &amp; metode pembayaran
              </p>
            </div>
          </div>
        )}

        {/* STATE 3: Review & Confirm */}
        {!scanning && result && (
          <div className="mt-4 space-y-4">
            {/* Top summary bar with preview + badges */}
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#151B32]">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Preview nota"
                  className="h-16 w-14 shrink-0 rounded-xl object-cover border border-slate-200 dark:border-white/15"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      result.agent.mode === 'ai'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                    }`}
                  >
                    {result.agent.mode === 'ai' ? `Akurasi ${confidencePct}%` : 'Mode Demo'}
                  </span>
                  {result.receipt.paymentMethod && (
                    <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                      {result.receipt.paymentMethod}
                    </span>
                  )}
                </div>
                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {merchant || result.receipt.merchant}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {editableItems.length} item terbaca
                </p>
              </div>
              <button
                type="button"
                onClick={resetScan}
                className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-slate-100 dark:border-white/15 dark:bg-[#1C2340]"
              >
                <RefreshCw className="h-3 w-3" />
                Ulang
              </button>
            </div>

            {/* Warnings & Duplicates */}
            {result.warnings.length > 0 && (
              <div className="space-y-1.5 rounded-2xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/50 dark:text-amber-200">
                {result.warnings.map((w, i) => (
                  <p key={i} className="flex items-start gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </p>
                ))}
                {result.duplicates.length > 0 && (
                  <div className="mt-1 pl-5 text-[11px] opacity-90">
                    {result.duplicates.map((d) => (
                      <p key={d.id}>
                        • {d.date} — {d.merchant || 'Tanpa merchant'} ({formatCurrency(d.amount, 'IDR')})
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Editable Receipt Items Breakdown */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden dark:border-white/10 dark:bg-[#151B32]">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => setShowItems((v) => !v)}
                  className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]"
                >
                  <span>Rincian Item Nota ({editableItems.length})</span>
                  {showItems ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowItems(true);
                    setEditingItems((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    editingItems
                      ? 'bg-primary text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-[var(--text-primary)] hover:bg-slate-100 dark:border-white/15 dark:bg-[#1C2340] dark:hover:bg-[#252D4F]'
                  }`}
                >
                  {editingItems ? (
                    <>
                      <Check className="h-3 w-3" />
                      Selesai Ubah
                    </>
                  ) : (
                    <>
                      <Pencil className="h-3 w-3" />
                      Ubah Rincian
                    </>
                  )}
                </button>
              </div>

              {showItems && (
                <div className="border-t border-slate-200 px-3.5 py-2.5 text-xs space-y-2 dark:border-white/10">
                  {editingItems ? (
                    <div className="space-y-2">
                      {editableItems.length === 0 ? (
                        <p className="text-center py-2 text-[11px] text-[var(--text-secondary)]">
                          Belum ada item. Klik &ldquo;Tambah Item&rdquo; untuk menambahkan rincian nota.
                        </p>
                      ) : (
                        <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                          {editableItems.map((item) => (
                            <div
                              key={item.id}
                              className="grid grid-cols-[1fr_56px_96px_28px] items-center gap-1.5"
                            >
                              <input
                                type="text"
                                value={item.name}
                                placeholder="Nama item"
                                aria-label="Nama item"
                                onChange={(e) =>
                                  handleUpdateItem(item.id, { name: e.target.value })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-[#0F1426] dark:text-white"
                              />
                              <input
                                type="number"
                                min={1}
                                value={item.quantity}
                                aria-label="Jumlah item"
                                title="Qty"
                                onChange={(e) =>
                                  handleUpdateItem(item.id, {
                                    quantity: Math.max(1, parseInt(e.target.value || '1', 10) || 1),
                                  })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs tabular-nums text-slate-900 dark:border-white/15 dark:bg-[#0F1426] dark:text-white"
                              />
                              <input
                                type="number"
                                min={0}
                                value={item.total}
                                aria-label="Harga subtotal item"
                                title="Harga total item"
                                onChange={(e) =>
                                  handleUpdateItem(item.id, {
                                    total: Math.max(0, Number(e.target.value || 0)),
                                  })
                                }
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-right text-xs font-semibold tabular-nums text-slate-900 dark:border-white/15 dark:bg-[#0F1426] dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(item.id)}
                                aria-label="Hapus item"
                                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-white/10">
                        <button
                          type="button"
                          onClick={handleAddItem}
                          className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20"
                        >
                          <Plus className="h-3 w-3" />
                          Tambah Item
                        </button>
                        <span className="text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                          Subtotal: {formatCurrency(editableItemsSum, currencyCode)}
                        </span>
                      </div>
                    </div>
                  ) : editableItems.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Tidak ada rincian item terbaca. Klik <strong>Ubah Rincian</strong> jika ingin menambahkan item.
                    </p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {editableItems.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2">
                          <span className="truncate text-[var(--text-primary)]">
                            {item.name || 'Item'}
                            {item.quantity > 1 && (
                              <span className="ml-1 text-[var(--text-secondary)]">
                                x{item.quantity}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">
                            {formatCurrency(item.total, currencyCode)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(result.receipt.tax || result.receipt.serviceCharge || result.receipt.discount) && (
                    <div className="border-t border-slate-200 pt-1.5 space-y-0.5 text-[11px] text-[var(--text-secondary)] dark:border-white/10">
                      {result.receipt.tax ? (
                        <div className="flex justify-between">
                          <span>Pajak (PPN/PB1)</span>
                          <span className="tabular-nums">
                            {formatCurrency(result.receipt.tax, currencyCode)}
                          </span>
                        </div>
                      ) : null}
                      {result.receipt.serviceCharge ? (
                        <div className="flex justify-between">
                          <span>Service Charge</span>
                          <span className="tabular-nums">
                            {formatCurrency(result.receipt.serviceCharge, currencyCode)}
                          </span>
                        </div>
                      ) : null}
                      {result.receipt.discount ? (
                        <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                          <span>Diskon / Promo</span>
                          <span className="tabular-nums">
                            -{formatCurrency(result.receipt.discount, currencyCode)}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Editable Confirmation Form */}
            <form onSubmit={handleConfirmSave} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Total Pengeluaran ({result.suggestion.currency || 'IDR'})
                </label>
                <CurrencyInput
                  required
                  currency={result.suggestion.currency || 'IDR'}
                  value={amount}
                  onValueChange={(canonical) => setAmount(canonical)}
                  className="mt-1"
                  inputClassName="text-lg font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Kategori
                  </label>
                  <select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Dompet Pembayaran
                  </label>
                  <select
                    required
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Merchant / Toko
                  </label>
                  <input
                    type="text"
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                    placeholder="Nama toko"
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Catatan (otomatis mengikuti rincian item)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button type="button" variant="secondary" onClick={handleClose} className="flex-1">
                  Batal
                </Button>
                <Button type="submit" disabled={saving} className="flex-[2]" size="lg">
                  {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
