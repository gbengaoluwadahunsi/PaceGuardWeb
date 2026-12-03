import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from './crypto.js';

const key = 'a'.repeat(64);

describe('Deriv token encryption', () => {
  it('round-trips a token payload', () => {
    const plain = JSON.stringify({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
    const ciphertext = encryptSecret(plain, key);
    expect(ciphertext).not.toContain('access-token');
    expect(decryptSecret(ciphertext, key)).toBe(plain);
  });

  it('rejects tampered ciphertext', () => {
    const ciphertext = encryptSecret('secret', key);
    const parts = ciphertext.split('.');
    parts[2] = parts[2].slice(0, -2) + 'AA';
    expect(() => decryptSecret(parts.join('.'), key)).toThrow();
  });

  it('rejects an invalid key length', () => {
    expect(() => encryptSecret('secret', 'abcd')).toThrow();
  });
});
