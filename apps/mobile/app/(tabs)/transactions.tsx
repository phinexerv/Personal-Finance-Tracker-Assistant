import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { designTokens, formatCurrency } from '@fintrack/shared';
import { mobileApi } from '../../src/lib/api';

interface TxItem {
  id: string;
  type: string;
  amount: string;
  currency: string;
  date: string;
  merchant: string | null;
}

export default function TransactionsTab() {
  const [items, setItems] = useState<TxItem[]>([]);

  useEffect(() => {
    mobileApi
      .getTransactions({ page: 1, limit: 30 })
      .then((res) => setItems(res.data as unknown as TxItem[]))
      .catch(() => undefined);
  }, []);

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={{ padding: 16, gap: 10 }}
      data={items}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={<Text style={styles.empty}>Belum ada transaksi.</Text>}
      renderItem={({ item }) => (
        <View style={styles.card}>
          <View>
            <Text style={styles.title}>{item.merchant || item.type}</Text>
            <Text style={styles.sub}>{item.date.slice(0, 10)}</Text>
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
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: designTokens.colors.light.background },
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
  amount: { fontWeight: '700' },
});
