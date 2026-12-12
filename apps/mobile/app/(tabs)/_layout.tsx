import React from 'react';
import { Tabs } from 'expo-router';
import { designTokens } from '@fintrack/shared';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: designTokens.colors.light.primary,
        headerStyle: { backgroundColor: designTokens.colors.light.surface },
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transaksi' }} />
      <Tabs.Screen name="budgets" options={{ title: 'Anggaran' }} />
      <Tabs.Screen name="assistant" options={{ title: 'Asisten AI' }} />
      <Tabs.Screen name="more" options={{ title: 'Lainnya' }} />
    </Tabs>
  );
}
