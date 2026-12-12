import { useCallback, useEffect, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const BIOMETRIC_PREF_KEY = 'fintrack_biometric_enabled';

export function useBiometricLock() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [unlocked, setUnlocked] = useState(true);

  useEffect(() => {
    Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      SecureStore.getItemAsync(BIOMETRIC_PREF_KEY),
    ])
      .then(([hasHw, enrolled, pref]) => {
        setSupported(hasHw && enrolled);
        const isOn = pref === 'true' && hasHw && enrolled;
        setEnabled(isOn);
        setUnlocked(!isOn);
      })
      .catch(() => undefined);
  }, []);

  const authenticate = useCallback(async (): Promise<boolean> => {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Buka FinTrack Assistant',
      cancelLabel: 'Batal',
      fallbackLabel: 'Gunakan PIN Perangkat',
    });
    if (res.success) {
      setUnlocked(true);
    }
    return res.success;
  }, []);

  const toggleBiometric = useCallback(async (next: boolean) => {
    await SecureStore.setItemAsync(BIOMETRIC_PREF_KEY, next ? 'true' : 'false');
    setEnabled(next);
    if (!next) setUnlocked(true);
  }, []);

  return { supported, enabled, unlocked, authenticate, toggleBiometric };
}
