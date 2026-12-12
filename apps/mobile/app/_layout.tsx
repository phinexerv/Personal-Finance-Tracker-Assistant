import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { designTokens } from '@fintrack/shared';
import { useBiometricLock } from '../src/hooks/useBiometricLock';
import { isLoggedIn } from '../src/lib/api';

export default function RootLayout() {
  const router = useRouter();
  const { unlocked, enabled, authenticate } = useBiometricLock();

  useEffect(() => {
    isLoggedIn().then((logged) => {
      if (!logged) {
        router.replace('/login');
      }
    });
  }, [router]);

  if (enabled && !unlocked) {
    return (
      <View style={styles.lockScreen}>
        <Text style={styles.lockTitle}>FinTrack Terkunci</Text>
        <Text style={styles.lockDesc}>Gunakan biometrik untuk membuka data keuangan Anda.</Text>
        <Pressable onPress={authenticate} style={styles.unlockBtn}>
          <Text style={styles.unlockText}>Buka dengan Biometrik</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" />
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  lockScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: designTokens.colors.light.background,
  },
  lockTitle: { fontSize: 22, fontWeight: '700', color: designTokens.colors.light.textPrimary },
  lockDesc: { marginTop: 8, textAlign: 'center', color: designTokens.colors.light.textSecondary },
  unlockBtn: {
    marginTop: 20,
    backgroundColor: designTokens.colors.light.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  unlockText: { color: '#FFFFFF', fontWeight: '700' },
});
