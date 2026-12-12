import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { designTokens } from '@fintrack/shared';
import { mobileApi } from '../lib/api';

interface SimpleOption {
  id: string;
  name: string;
  type?: string;
}

export function QuickAddSheet({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accounts, setAccounts] = useState<SimpleOption[]>([]);
  const [categories, setCategories] = useState<SimpleOption[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    Promise.all([mobileApi.getAccounts(), mobileApi.getCategories(type)])
      .then(([accRes, catRes]) => {
        const accs = accRes.accounts as unknown as SimpleOption[];
        const cats = catRes as unknown as SimpleOption[];
        setAccounts(accs);
        setCategories(cats);
        if (accs[0]) setAccountId(accs[0].id);
        if (cats[0]) setCategoryId(cats[0].id);
      })
      .catch(() => undefined);
  }, [visible, type]);

  async function handleSave() {
    if (!amount || !accountId || !categoryId) {
      Alert.alert('Data belum lengkap', 'Masukkan nominal dan pilih kategori terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      await mobileApi.createTransaction({
        accountId,
        categoryId,
        type,
        amount,
        currency: 'IDR',
        exchangeRate: '1',
        date: new Date(),
        merchant: merchant || undefined,
      });
      setAmount('');
      setMerchant('');
      onSaved();
      onClose();
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal menyimpan transaksi');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>+ Transaksi Cepat</Text>
            <Pressable onPress={onClose}>
              <Text style={styles.closeText}>Tutup</Text>
            </Pressable>
          </View>

          <View style={styles.typeRow}>
            {(['EXPENSE', 'INCOME'] as const).map((t) => (
              <Pressable
                key={t}
                onPress={() => setType(t)}
                style={[styles.typeBtn, type === t && styles.typeBtnActive]}
              >
                <Text style={[styles.typeBtnText, type === t && styles.typeBtnTextActive]}>
                  {t === 'EXPENSE' ? 'Pengeluaran' : 'Pemasukan'}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            keyboardType="numeric"
            placeholder="Nominal (contoh: 35000)"
            value={amount}
            onChangeText={setAmount}
            style={styles.amountInput}
          />

          <Text style={styles.label}>Kategori Cepat</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
            {categories.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setCategoryId(c.id)}
                style={[styles.chip, categoryId === c.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, categoryId === c.id && styles.chipTextActive]}>
                  {c.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <Text style={styles.label}>Dompet</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
            {accounts.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => setAccountId(a.id)}
                style={[styles.chip, accountId === a.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, accountId === a.id && styles.chipTextActive]}>
                  {a.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <TextInput
            placeholder="Keterangan / Merchant (opsional)"
            value={merchant}
            onChangeText={setMerchant}
            style={styles.input}
          />

          <Pressable onPress={handleSave} disabled={saving} style={styles.submitBtn}>
            <Text style={styles.submitText}>{saving ? 'Menyimpan...' : 'Simpan Transaksi'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: designTokens.colors.light.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: designTokens.colors.light.textPrimary },
  closeText: { color: designTokens.colors.light.primary, fontWeight: '600' },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: designTokens.colors.light.surfaceMuted,
    alignItems: 'center',
  },
  typeBtnActive: { backgroundColor: designTokens.colors.light.primary },
  typeBtnText: { fontWeight: '600', color: designTokens.colors.light.textSecondary },
  typeBtnTextActive: { color: '#FFFFFF' },
  amountInput: {
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 22,
    fontWeight: '700',
  },
  label: { fontSize: 12, fontWeight: '600', color: designTokens.colors.light.textSecondary },
  chips: { maxHeight: 40 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: designTokens.colors.light.primary,
    borderColor: designTokens.colors.light.primary,
  },
  chipText: { fontSize: 12, color: designTokens.colors.light.textPrimary },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    borderRadius: 10,
    padding: 10,
    fontSize: 14,
  },
  submitBtn: {
    backgroundColor: designTokens.colors.light.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
