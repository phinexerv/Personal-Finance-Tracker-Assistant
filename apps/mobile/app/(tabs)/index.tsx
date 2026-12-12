import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { designTokens, formatCurrency } from '@fintrack/shared';
import { QuickAddSheet } from '../../src/components/QuickAddSheet';
import { mobileApi } from '../../src/lib/api';

interface MobileDashboard {
  currency: string;
  totalBalance: string;
  cashflow: { income: string; expense: string; net: string };
  recentTransactions: Array<{
    id: string;
    type: string;
    amount: string;
    currency: string;
    merchant: string | null;
    date: string;
  }>;
}

export default function DashboardTab() {
  const [data, setData] = useState<MobileDashboard | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await mobileApi.getDashboard();
      setData(res as unknown as MobileDashboard);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const cur = data?.currency ?? 'IDR';

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      >
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Total Saldo</Text>
          <Text style={styles.balanceValue}>
            {formatCurrency(data?.totalBalance ?? '0', cur)}
          </Text>
          <View style={styles.cashflowRow}>
            <View>
              <Text style={styles.cfLabel}>Pemasukan</Text>
              <Text style={styles.cfIncome}>{formatCurrency(data?.cashflow.income ?? '0', cur)}</Text>
            </View>
            <View>
              <Text style={styles.cfLabel}>Pengeluaran</Text>
              <Text style={styles.cfExpense}>{formatCurrency(data?.cashflow.expense ?? '0', cur)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Transaksi Terbaru</Text>
        {(data?.recentTransactions ?? []).map((tx) => (
          <View key={tx.id} style={styles.txRow}>
            <View>
              <Text style={styles.txMerchant}>{tx.merchant || tx.type}</Text>
              <Text style={styles.txDate}>{tx.date.slice(0, 10)}</Text>
            </View>
            <Text style={[styles.txAmt, tx.type === 'INCOME' ? styles.income : styles.expense]}>
              {tx.type === 'INCOME' ? '+' : '-'}
              {formatCurrency(tx.amount, tx.currency)}
            </Text>
          </View>
        ))}
      </ScrollView>

      <Pressable onPress={() => setQuickAddOpen(true)} style={styles.fab}>
        <Text style={styles.fabText}>+ Transaksi</Text>
      </Pressable>

      <QuickAddSheet
        visible={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSaved={load}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: designTokens.colors.light.background },
  scroll: { padding: 16, paddingBottom: 90, gap: 12 },
  balanceCard: {
    backgroundColor: designTokens.colors.light.primary,
    borderRadius: 16,
    padding: 20,
  },
  balanceLabel: { color: '#CCFBF1', fontSize: 12 },
  balanceValue: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', marginTop: 4 },
  cashflowRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  cfLabel: { color: '#CCFBF1', fontSize: 11 },
  cfIncome: { color: '#BBF7D0', fontWeight: '700', fontSize: 14, marginTop: 2 },
  cfExpense: { color: '#FECACA', fontWeight: '700', fontSize: 14, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: designTokens.colors.light.surface,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
  },
  txMerchant: { fontWeight: '600', fontSize: 14 },
  txDate: { fontSize: 11, color: designTokens.colors.light.textSecondary, marginTop: 2 },
  txAmt: { fontWeight: '700', fontSize: 14 },
  income: { color: designTokens.colors.light.income },
  expense: { color: designTokens.colors.light.expense },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: designTokens.colors.light.primary,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 999,
    elevation: 5,
  },
  fabText: { color: '#FFFFFF', fontWeight: '700' },
});
