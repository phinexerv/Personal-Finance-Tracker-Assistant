import { describe, expect, it } from 'vitest';
import {
  ALL_INDONESIAN_INSTITUTIONS,
  BANK_CATEGORIES,
  EWALLET_CATEGORIES,
  INDONESIAN_BANKS,
  INDONESIAN_EWALLETS,
  searchIndonesianInstitutions,
} from './indonesian-institutions';

describe('Indonesian banks & e-wallets catalog', () => {
  it('has unique IDs across all banks and e-wallets', () => {
    const ids = ALL_INDONESIAN_INSTITUTIONS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers every bank and e-wallet category', () => {
    for (const cat of BANK_CATEGORIES) {
      expect(INDONESIAN_BANKS.some((b) => b.category === cat)).toBe(true);
    }
    for (const cat of EWALLET_CATEGORIES) {
      expect(INDONESIAN_EWALLETS.some((w) => w.category === cat)).toBe(true);
    }
  });

  it('finds banks and e-wallets by name, alias, category, or bank code', () => {
    expect(searchIndonesianInstitutions('brimo', 'BANK').some((b) => b.id === 'bank-bri')).toBe(
      true,
    );
    expect(searchIndonesianInstitutions('014', 'BANK').some((b) => b.id === 'bank-bca')).toBe(true);
    expect(
      searchIndonesianInstitutions('spay', 'EWALLET').some((w) => w.id === 'ewallet-shopeepay'),
    ).toBe(true);
    expect(searchIndonesianInstitutions('papua', 'BANK').some((b) => b.id === 'bpd-papua')).toBe(
      true,
    );
  });
});
