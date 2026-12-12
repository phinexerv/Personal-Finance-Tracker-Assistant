import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { designTokens, formatCurrency } from '@fintrack/shared';
import { useBiometricLock } from '../../src/hooks/useBiometricLock';
import { mobileApi } from '../../src/lib/api';

interface GoalRow {
  id: string;
  name: string;
  currentAmount: string;
  targetAmount: string;
  currency: string;
  progressPercentage: number;
}

export default function MoreTab() {
  const router = useRouter();
  const { supported, enabled, toggleBiometric } = useBiometricLock();
  const [goals, setGoals] = useState<GoalRow[]>([]);

  useEffect(() => {
    mobileApi
      .getGoals()
      .then((res) => setGoals(res as unknown as GoalRow[]))
      .catch(() => undefined);
  }, []);

  async function handleLogout() {
    await mobileApi.logout();
    router.replace('/login');
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Target Tabungan</Text>
        {goals.length === 0 ? (
          <Text style={styles.muted}>Belum ada target tabungan.</Text>
        ) : (
          goals.map((g) => (
            <View key={g.id} style={styles.goalRow}>
              <Text style={styles.goalName}>
                {g.name} ({g.progressPercentage}%)
              </Text>
              <Text style={styles.muted}>
                {formatCurrency(g.currentAmount, g.currency)} / {formatCurrency(g.targetAmount, g.currency)}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Keamanan Perangkat</Text>
        <View style={styles.switchRow}>
          <Text>Kunci Biometrik (Face ID / Sidik Jari)</Text>
          <Switch value={enabled} disabled={!supported} onValueChange={toggleBiometric} />
        </View>
      </View>

      <Pressable onPress={handleLogout} style={styles.logoutBtn}>
        <Text style={styles.logoutText}>Keluar dari Akun</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: designTokens.colors.light.background },
  card: {
    backgroundColor: designTokens.colors.light.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    gap: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  goalRow: { gap: 2 },
  goalName: { fontWeight: '600' },
  muted: { fontSize: 12, color: designTokens.colors.light.textSecondary },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logoutBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  logoutText: { color: '#FFFFFF', fontWeight: '700' },
});
