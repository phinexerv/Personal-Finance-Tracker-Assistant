'use client';

import React, { useEffect, useState } from 'react';
import { Camera, Check, Send, Sparkles, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface PendingActionCard {
  actionId: string;
  actionType: string;
  previewSummary: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
}

interface ProactiveInsight {
  type: string;
  severity: 'info' | 'warning';
  title: string;
  description: string;
}

const QUICK_PROMPTS = [
  'Tadi makan siang 35 ribu pakai GoPay',
  'Berapa pengeluaran makan bulan ini? Bandingkan dengan bulan lalu',
  'Cek status anggaran bulan ini',
  'Susun anggaran 50/30/20 untuk gaji 10 juta',
];

export default function AssistantPage() {
  const { toast, triggerRefresh } = useAppContext();
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Halo! Saya FinTrack, asisten keuangan pribadi Anda. Ketik transaksi dengan bahasa natural, unggah foto struk, atau tanyakan ringkasan pengeluaran Anda.',
    },
  ]);
  const [pendingActions, setPendingActions] = useState<PendingActionCard[]>([]);
  const [insights, setInsights] = useState<ProactiveInsight[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);

  useEffect(() => {
    apiClient
      .getProactiveInsights()
      .then((res) => {
        const list = (res as { insights?: ProactiveInsight[] }).insights ?? [];
        setInsights(list);
      })
      .catch(() => undefined);
  }, []);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;

    setInput('');
    setStreaming(true);

    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', content: trimmed },
      { id: assistantMsgId, role: 'assistant', content: '' },
    ]);

    try {
      await apiClient.streamAssistantChat({ conversationId, message: trimmed }, (event) => {
        if (event.type === 'meta') {
          setConversationId(event.conversationId);
        } else if (event.type === 'token') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: m.content + event.delta } : m,
            ),
          );
        } else if (event.type === 'action_required') {
          setPendingActions((prev) => [
            ...prev,
            {
              actionId: event.actionId,
              actionType: event.actionType,
              previewSummary: event.previewSummary,
              status: 'PENDING',
            },
          ]);
        } else if (event.type === 'error') {
          toast(event.message, 'error');
        }
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengirim pesan', 'error');
    } finally {
      setStreaming(false);
    }
  }

  async function handleConfirm(actionId: string) {
    try {
      await apiClient.confirmAssistantAction(actionId);
      setPendingActions((prev) =>
        prev.map((a) => (a.actionId === actionId ? { ...a, status: 'CONFIRMED' } : a)),
      );
      toast('Data berhasil disimpan sesuai konfirmasi Anda!', 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal konfirmasi aksi', 'error');
    }
  }

  async function handleReject(actionId: string) {
    try {
      await apiClient.rejectAssistantAction(actionId);
      setPendingActions((prev) =>
        prev.map((a) => (a.actionId === actionId ? { ...a, status: 'REJECTED' } : a)),
      );
      toast('Aksi dibatalkan', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menolak aksi', 'error');
    }
  }

  async function handleOcrUpload(file: File) {
    const fd = new FormData();
    fd.append('file', file);
    if (conversationId) fd.append('conversationId', conversationId);
    try {
      const res = (await apiClient.ocrReceipt(fd)) as {
        conversationId?: string;
        pendingAction?: { id: string; actionType: string; previewSummary: string };
      };
      if (res.conversationId) setConversationId(res.conversationId);
      if (res.pendingAction) {
        setPendingActions((prev) => [
          ...prev,
          {
            actionId: res.pendingAction!.id,
            actionType: res.pendingAction!.actionType,
            previewSummary: res.pendingAction!.previewSummary,
            status: 'PENDING',
          },
        ]);
        setMessages((prev) => [
          ...prev,
          {
            id: `ocr-${Date.now()}`,
            role: 'assistant',
            content: `Struk "${file.name}" berhasil dipindai. Silakan periksa kartu konfirmasi di bawah untuk menyimpannya.`,
          },
        ]);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memindai struk', 'error');
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2 flex flex-col h-[calc(100vh-11rem)]">
        <div className="mb-3">
          <h1 className="p3-title text-2xl sm:text-3xl">FinTrack Asisten AI</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Semua angka dihitung dari data asli Anda. Perubahan data selalu menunggu konfirmasi Anda.
          </p>
        </div>

        <Card className="flex-1 flex flex-col overflow-hidden p-0">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-gradient-to-r from-[#00D8FF] to-[#4CEBFF] text-[#031233] font-semibold shadow-p3-glow'
                      : 'border border-border bg-surface-muted/60 backdrop-blur-md'
                  }`}
                >
                  {m.content || (streaming ? 'Sedang mengetik...' : '')}
                </div>
              </div>
            ))}

            {pendingActions.map((act) => (
              <div
                key={act.actionId}
                className="rounded-xl border border-primary/50 border-l-4 border-l-[#FF1F53] bg-primary/10 backdrop-blur-md p-4 text-sm shadow-p3-glow"
              >
                <p className="font-semibold text-primary">Konfirmasi Perubahan Data</p>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed">{act.previewSummary}</p>
                {act.status === 'PENDING' ? (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" onClick={() => handleConfirm(act.actionId)}>
                      <Check className="h-3.5 w-3.5" /> Konfirmasi & Simpan
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleReject(act.actionId)}>
                      <X className="h-3.5 w-3.5" /> Tolak
                    </Button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs font-semibold">
                    Status: {act.status === 'CONFIRMED' ? 'Tersimpan' : 'Dibatalkan'}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="border-t border-border p-3 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="rounded-full border border-border px-2.5 py-1 text-[11px] hover:bg-surface-muted"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex items-center gap-2"
            >
              <label
                title="Scan Struk (OCR)"
                className="cursor-pointer rounded-lg border border-border p-2.5 hover:bg-surface-muted"
              >
                <Camera className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleOcrUpload(f);
                  }}
                />
              </label>
              <input
                type="text"
                placeholder='Contoh: "tadi makan siang 35 ribu pakai gopay"'
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              <Button type="submit" disabled={streaming}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </Card>
      </div>

      {/* Insight Proaktif */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <h2 className="p3-title text-lg">Insight Proaktif</h2>
        </div>
        {insights.length === 0 ? (
          <Card>
            <p className="text-sm text-[var(--text-secondary)]">
              Catat beberapa transaksi agar FinTrack dapat mendeteksi anomali, langganan berulang, dan proyeksi akhir bulan.
            </p>
          </Card>
        ) : (
          insights.map((ins, i) => (
            <Card key={i} className={ins.severity === 'warning' ? 'border-warning/60 border-l-4 border-l-warning' : 'border-l-4 border-l-primary'}>
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">{ins.type}</p>
              <h3 className="mt-1 font-semibold text-sm">{ins.title}</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">{ins.description}</p>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
