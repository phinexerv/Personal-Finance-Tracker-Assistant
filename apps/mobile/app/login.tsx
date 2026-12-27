import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { designTokens } from '@fintrack/shared';
import { mobileApi } from '../src/lib/api';

export default function MobileLoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('demo@fintrack.id');
  const [password, setPassword] = useState('Demo1234!');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setLoading(true);
    try {
      await mobileApi.login({ email, password, deviceName: 'FinTrack Mobile' });
      router.replace('/(tabs)');
    } catch (err) {
      Alert.alert('Login Gagal', err instanceof Error ? err.message : 'Periksa email/password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.logo}>FinTrack Assistant</Text>
      <Text style={styles.subtitle}>Personal Finance Tracker &amp; Assistant</Text>

      <TextInput
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />
      <TextInput
        secureTextEntry
        placeholder="Password"
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />

      <Pressable onPress={handleLogin} disabled={loading} style={styles.btn}>
        <Text style={styles.btnText}>{loading ? 'Memproses...' : 'Masuk'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: designTokens.colors.light.background,
    gap: 12,
  },
  logo: { fontSize: 26, fontWeight: '800', color: designTokens.colors.light.primary, textAlign: 'center' },
  subtitle: { textAlign: 'center', color: designTokens.colors.light.textSecondary, marginBottom: 16 },
  input: {
    backgroundColor: designTokens.colors.light.surface,
    borderWidth: 1,
    borderColor: designTokens.colors.light.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
  },
  btn: {
    backgroundColor: designTokens.colors.light.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
});
