import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { designTokens } from '@fintrack/shared';
import { mobileApi } from '../../src/lib/api';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface PendingCard {
  actionId: string;
  previewSummary: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
}

export default function AssistantTab() {
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'init',
      role: 'assistant',
      content: 'Halo! Saya FinTrack. Ketik "tadi makan siang 35 ribu pakai gopay" atau foto struk Anda.',
    },
  ]);
  const [pending, setPending] = useState<PendingCard[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setBusy(true);
    const aId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: text },
      { id: aId, role: 'assistant', content: '' },
    ]);

    try {
      await mobileApi.streamAssistantChat({ conversationId, message: text }, (ev) => {
        if (ev.type === 'meta') setConversationId(ev.conversationId);
        if (ev.type === 'token') {
          setMessages((prev) =>
            prev.map((m) => (m.id === aId ? { ...m, content: m.content + ev.delta } : m)),
          );
        }
        if (ev.type === 'action_required') {
          setPending((prev) => [
            ...prev,
            { actionId: ev.actionId, previewSummary: ev.previewSummary, status: 'PENDING' },
          ]);
        }
      });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Gagal menghubungi Asisten');
    } finally {
      setBusy(false);
    }
  }

  async function scanReceipt() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Izin Kamera', 'Izinkan akses kamera untuk memindai struk.');
      return;
    }
    const shot = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (shot.canceled || !shot.assets[0]) return;
    const asset = shot.assets[0];
    const fd = new FormData();
    fd.append('file', {
      uri: asset.uri,
      name: asset.fileName ?? 'struk.jpg',
      type: asset.mimeType ?? 'image/jpeg',
    } as unknown as Blob);

    try {
      const res = (await mobileApi.ocrReceipt(fd)) as {
        pendingAction?: { id: string; previewSummary: string };
      };
      if (res.pendingAction) {
        setPending((prev) => [
          ...prev,
          {
            actionId: res.pendingAction!.id,
            previewSummary: res.pendingAction!.previewSummary,
            status: 'PENDING',
          },
        ]);
      }
    } catch (err) {
      Alert.alert('Scan Gagal', err instanceof Error ? err.message : 'Gagal membaca struk');
    }
  }

  async function resolveAction(actionId: string, confirm: boolean) {
    try {
      if (confirm) {
        await mobileApi.confirmAssistantAction(actionId);
      } else {
        await mobileApi.rejectAssistantAction(actionId);
      }
      setPending((prev) =>
        prev.map((p) =>
          p.actionId === actionId ? { ...p, status: confirm ? 'CONFIRMED' : 'REJECTED' } : p,
        ),
      );
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal memproses konfirmasi');
    }
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.chatList}>
        {messages.map((m) => (
          <View
            key={m.id}
            style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.aiBubble]}
          >
            <Text style={m.role === 'user' ? styles.userText : styles.aiText}>{m.content}</Text>
          </View>
        ))}

        {pending.map((p) => (
          <View key={p.actionId} style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Konfirmasi Perubahan Data</Text>
            <Text style={styles.confirmBody}>{p.previewSummary}</Text>
            {p.status === 'PENDING' ? (
              <View style={styles.confirmBtns}>
                <Pressable onPress={() => resolveAction(p.actionId, true)} style={styles.confirmOk}>
                  <Text style={styles.confirmOkText}>Konfirmasi</Text>
                </Pressable>
                <Pressable onPress={() => resolveAction(p.actionId, false)} style={styles.confirmNo}>
                  <Text>Tolak</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={styles.statusText}>
                Status: {p.status === 'CONFIRMED' ? 'Tersimpan' : 'Dibatalkan'}
              </Text>
            )}
          </View>
        ))}
      </ScrollView>

      <View style={styles.composer}>
        <Pressable onPress={scanReceipt} style={styles.camBtn}>
          <Text style={styles.camText}>OCR</Text>
        </Pressable>
        <TextInput
          placeholder="Tanya atau catat transaksi..."
          value={input}
          onChangeText={setInput}
          style={styles.input}
        />
        <Pressable onPress={send} disabled={busy} style={styles.sendBtn}>
          <Text style={styles.sendText}>Kirim</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: designTokens.colors.light.background },
  chatList: { padding: 16, gap: 10 },
  bubble: { maxWidth: '85%', padding: 12, borderRadius: 14 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: designTokens.colors.light.primary },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: designTokens.colors.light.surface,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
  },
  userText: { color: '#FFFFFF' },
  aiText: { color: designTokens.colors.light.textPrimary },
  confirmCard: {
    borderWidth: 1.5,
    borderColor: designTokens.colors.light.primary,
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  confirmTitle: { fontWeight: '700', color: designTokens.colors.light.primary },
  confirmBody: { fontSize: 12, color: designTokens.colors.light.textPrimary },
  confirmBtns: { flexDirection: 'row', gap: 10 },
  confirmOk: {
    backgroundColor: designTokens.colors.light.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  confirmOkText: { color: '#FFFFFF', fontWeight: '700' },
  confirmNo: {
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  statusText: { fontSize: 12, fontWeight: '700' },
  composer: {
    flexDirection: 'row',
    padding: 10,
    gap: 8,
    backgroundColor: designTokens.colors.light.surface,
    borderTopWidth: 1,
    borderColor: designTokens.colors.light.border,
  },
  camBtn: {
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
  },
  camText: { fontSize: 12, fontWeight: '700' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    borderRadius: 8,
    paddingHorizontal: 10,
  },
  sendBtn: {
    backgroundColor: designTokens.colors.light.primary,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 8,
  },
  sendText: { color: '#FFFFFF', fontWeight: '700' },
});
