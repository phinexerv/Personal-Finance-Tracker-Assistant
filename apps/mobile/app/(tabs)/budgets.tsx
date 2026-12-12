import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { designTokens, formatCurrency } from '@fintrack/shared';
import { mobileApi } from '../../src/lib/api';

interface BudgetRow {
  id: string;
  category: { name: string };
  spent: string;
  limit: string;
  percentage: number;
  level: 'OK' | 'WARNING_80' | 'EXCEEDED_100';
  currency: string;
}

export default function BudgetsTab() {
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);

  useEffect(() => {
    mobileApi
      .getBudgets()
      .then((res) => setBudgets(res as unknown as BudgetRow[]))
      .catch(() => undefined);
  }, []);

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ padding: 16, gap: 12 }}>
      {budgets.length === 0 ? (
        <Text style={styles.empty}>Belum ada anggaran bulan ini.</Text>
      ) : (
        budgets.map((b) => (
          <View key={b.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.name}>{b.category.name}</Text>
              <Text style={styles.pct}>{b.percentage}%</Text>
            </View>
            <Text style={styles.nums}>
              {formatCurrency(b.spent, b.currency)} / {formatCurrency(b.limit, b.currency)}
            </Text>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {
                    width: `${Math.min(100, b.percentage)}%`,
                    backgroundColor:
                      b.level === 'EXCEEDED_100'
                        ? designTokens.colors.light.expense
                        : b.level === 'WARNING_80'
                          ? designTokens.colors.light.warning
                          : designTokens.colors.light.primary,
                  },
                ]}
              />
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: designTokens.colors.light.background },
  empty: { textAlign: 'center', marginTop: 40, color: designTokens.colors.light.textSecondary },
  card: {
    backgroundColor: designTokens.colors.light.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    gap: 6,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  name: { fontWeight: '700', fontSize: 15 },
  pct: { fontWeight: '700', color: designTokens.colors.light.primary },
  nums: { fontSize: 12, color: designTokens.colors.light.textSecondary },
  track: {
    height: 8,
    borderRadius: 99,
    backgroundColor: designTokens.colors.light.surfaceMuted,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 99 },
});
