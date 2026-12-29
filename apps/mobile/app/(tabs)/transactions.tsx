import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { designTokens, formatCurrency } from '@fintrack/shared';
import { mobileApi } from '../../src/lib/api';

interface CategoryOption {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  color?: string;
}

interface TxItem {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: string;
  currency: string;
  date: string;
  merchant: string | null;
  category: { id: string; name: string; color?: string } | null;
}

export default function TransactionsTab() {
  const [items, setItems] = useState<TxItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [editingTx, setEditingTx] = useState<TxItem | null>(null);

  useEffect(() => {
    Promise.all([
      mobileApi.getTransactions({ page: 1, limit: 30 }).catch(() => ({ data: [] })),
      mobileApi.getCategories().catch(() => []),
    ]).then(([txRes, catRes]) => {
      setItems(txRes.data as unknown as TxItem[]);
      setCategories(catRes as unknown as CategoryOption[]);
    });
  }, []);

  async function handlePickCategory(cat: CategoryOption) {
    if (!editingTx) return;
    const target = editingTx;
    setEditingTx(null);
    try {
      await mobileApi.updateTransaction(target.id, { categoryId: cat.id });
      setItems((prev) =>
        prev.map((row) =>
          row.id === target.id
            ? { ...row, category: { id: cat.id, name: cat.name, color: cat.color } }
            : row,
        ),
      );
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal mengubah kategori');
    }
  }

  const eligibleCategories = editingTx
    ? categories.filter((c) => c.type === editingTx.type)
    : [];

  return (
    <View style={styles.container}>
      <FlatList
        style={styles.list}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text style={styles.empty}>Belum ada transaksi.</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.title}>{item.merchant || item.type}</Text>
              <Text style={styles.sub}>{item.date.slice(0, 10)}</Text>
              {item.type !== 'TRANSFER' && (
                <TouchableOpacity
                  onPress={() => setEditingTx(item)}
                  style={styles.catBadge}
                >
                  <View
                    style={[
                      styles.catDot,
                      { backgroundColor: item.category?.color || '#2528D0' },
                    ]}
                  />
                  <Text style={styles.catText}>
                    {item.category?.name || 'Pilih Kategori'} ▾
                  </Text>
                </TouchableOpacity>
              )}
            </View>
            <Text
              style={[
                styles.amount,
                {
                  color:
                    item.type === 'INCOME'
                      ? designTokens.colors.light.income
                      : designTokens.colors.light.expense,
                },
              ]}
            >
              {item.type === 'INCOME' ? '+' : '-'}
              {formatCurrency(item.amount, item.currency)}
            </Text>
          </View>
        )}
      />

      <Modal
        visible={Boolean(editingTx)}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingTx(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditingTx(null)}>
          <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Ubah Kategori Transaksi</Text>
            <Text style={styles.modalSub}>{editingTx?.merchant || 'Transaksi'}</Text>
            <ScrollView style={{ maxHeight: 340, marginTop: 12 }}>
              {eligibleCategories.map((cat) => {
                const active = editingTx?.category?.id === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => void handlePickCategory(cat)}
                    style={[styles.catOption, active && styles.catOptionActive]}
                  >
                    <View
                      style={[styles.catDot, { backgroundColor: cat.color || '#6366F1' }]}
                    />
                    <Text style={[styles.catOptionText, active && { fontWeight: '700' }]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: designTokens.colors.light.background },
  list: { flex: 1 },
  empty: { textAlign: 'center', marginTop: 40, color: designTokens.colors.light.textSecondary },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: designTokens.colors.light.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
  },
  title: { fontWeight: '600' },
  sub: { fontSize: 12, color: designTokens.colors.light.textSecondary, marginTop: 2 },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(37, 40, 208, 0.08)',
    gap: 6,
  },
  catDot: { width: 8, height: 8, borderRadius: 4 },
  catText: { fontSize: 11, fontWeight: '600', color: '#2528D0' },
  amount: { fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
  },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  modalSub: { fontSize: 12, color: designTokens.colors.light.textSecondary, marginTop: 2 },
  catOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  catOptionActive: { backgroundColor: 'rgba(37, 40, 208, 0.08)' },
  catOptionText: { fontSize: 14 },
});
