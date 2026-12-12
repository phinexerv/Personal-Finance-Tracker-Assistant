import { describe, expect, it } from 'vitest';
import { decryptSensitiveText, encryptSensitiveText, sha256 } from './crypto';

describe('crypto utils', () => {
  const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  it('produces deterministic sha256 hashes', () => {
    expect(sha256('fintrack')).toBe(sha256('fintrack'));
    expect(sha256('fintrack')).not.toBe(sha256('fintrack2'));
  });

  it('encrypts and decrypts sensitive text with AES-256-GCM', () => {
    const encrypted = encryptSensitiveText('nomor-rekening-rahasia-1234', key);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(decryptSensitiveText(encrypted, key)).toBe('nomor-rekening-rahasia-1234');
  });

  it('throws when ciphertext is tampered with', () => {
    const encrypted = encryptSensitiveText('rahasia', key);
    const parts = encrypted.split(':');
    const tampered = `${parts[0]}:${parts[1]}:00${parts[2].slice(2)}`;
    expect(() => decryptSensitiveText(tampered, key)).toThrow();
  });
});
