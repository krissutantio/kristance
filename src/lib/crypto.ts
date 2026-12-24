/**
 * Pure Web Crypto API helpers for Kristance end-to-end encryption.
 * Zero DOM dependencies so Node tests can run directly against this module.
 */

// Crockford Base32 (32 chars, excludes I, L, O, U to avoid visual confusion)
const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function getWebCrypto(): Crypto {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return globalThis.crypto;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const cleaned = input.trim();
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = cleaned.replace(/-/g, '+').replace(/_/g, '/') + padding;
  return base64ToBytes(base64);
}

export function generateCoupleKeyBytes(): Uint8Array {
  const bytes = new Uint8Array(32);
  getWebCrypto().getRandomValues(bytes);
  return bytes;
}

export function generateInviteCode(): string {
  const bytes = new Uint8Array(16);
  getWebCrypto().getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function importAesKey(rawBytes: Uint8Array): Promise<CryptoKey> {
  if (rawBytes.byteLength !== 32) {
    throw new Error(`Invalid encryption key length (${rawBytes.byteLength} bytes; expected 32).`);
  }
  return getWebCrypto().subtle.importKey(
    'raw',
    toArrayBuffer(rawBytes),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function sha256Bytes(input: string | Uint8Array): Promise<Uint8Array> {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = await getWebCrypto().subtle.digest('SHA-256', toArrayBuffer(data));
  return new Uint8Array(digest);
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = await sha256Bytes(input);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeKeyFingerprint(rawKeyBytes: Uint8Array): Promise<string> {
  const hex = (await sha256Hex(rawKeyBytes)).toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export interface EncryptedTextPayload {
  ciphertext: string;
  iv: string;
}

export interface EncryptedBytesPayload {
  ciphertext: Uint8Array;
  iv: string;
}

export async function encryptBytes(
  key: CryptoKey,
  data: Uint8Array,
): Promise<EncryptedBytesPayload> {
  const iv = new Uint8Array(12);
  getWebCrypto().getRandomValues(iv);
  const encrypted = await getWebCrypto().subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(data),
  );
  return {
    ciphertext: new Uint8Array(encrypted),
    iv: bytesToBase64(iv),
  };
}

export async function decryptBytes(
  key: CryptoKey,
  payload: EncryptedBytesPayload,
): Promise<Uint8Array> {
  const iv = base64ToBytes(payload.iv);
  const decrypted = await getWebCrypto().subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(payload.ciphertext),
  );
  return new Uint8Array(decrypted);
}

export async function encryptText(
  key: CryptoKey,
  plaintext: string,
): Promise<EncryptedTextPayload> {
  const encoded = new TextEncoder().encode(plaintext);
  const { ciphertext, iv } = await encryptBytes(key, encoded);
  return {
    ciphertext: bytesToBase64(ciphertext),
    iv,
  };
}

export async function decryptText(
  key: CryptoKey,
  payload: EncryptedTextPayload,
): Promise<string> {
  const bytes = await decryptBytes(key, {
    ciphertext: base64ToBytes(payload.ciphertext),
    iv: payload.iv,
  });
  return new TextDecoder().decode(bytes);
}

function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += CROCKFORD_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += CROCKFORD_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(raw: string, expectedBytes: number): Uint8Array {
  const normalized = raw
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');

  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const idx = CROCKFORD_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error(`Unexpected character "${ch}" in recovery code.`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) {
    throw new Error('Recovery code check failed — the final character looks mistyped.');
  }

  if (out.length < expectedBytes) {
    throw new Error('Recovery code is too short. Please check that every character was copied.');
  }

  return new Uint8Array(out.slice(0, expectedBytes));
}

export async function encodeRecoveryCode(rawKeyBytes: Uint8Array): Promise<string> {
  if (rawKeyBytes.byteLength !== 32) {
    throw new Error('Recovery code requires a 32-byte encryption key.');
  }
  const digest = await sha256Bytes(rawKeyBytes);
  const combined = new Uint8Array(34);
  combined.set(rawKeyBytes, 0);
  combined[32] = digest[0];
  combined[33] = digest[1];

  const base32 = encodeBase32(combined); // 55 chars
  const groups: string[] = [];
  for (let i = 0; i < base32.length; i += 5) {
    groups.push(base32.slice(i, i + 5));
  }
  return `KRIS-${groups.join('-')}`;
}

export async function decodeRecoveryCode(code: string): Promise<Uint8Array> {
  const stripped = code.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const withoutPrefix = stripped.startsWith('KRIS') ? stripped.slice(4) : stripped;

  if (withoutPrefix.length !== 55) {
    throw new Error('Recovery code looks incomplete or has extra characters. Please check and try again.');
  }

  const combined = decodeBase32(withoutPrefix, 34);
  const keyBytes = combined.slice(0, 32);
  const checksum0 = combined[32];
  const checksum1 = combined[33];

  const expected = await sha256Bytes(keyBytes);
  if (expected[0] !== checksum0 || expected[1] !== checksum1) {
    throw new Error('Recovery code check failed — there is likely a typo in one or more characters.');
  }

  return keyBytes;
}

export function buildPairingPayload(inviteCode: string, rawKeyBytes: Uint8Array): string {
  if (!inviteCode.trim()) {
    throw new Error('Invite code cannot be empty.');
  }
  if (rawKeyBytes.byteLength !== 32) {
    throw new Error('Encryption key must be 32 bytes.');
  }
  return `${inviteCode.trim()}.${bytesToBase64Url(rawKeyBytes)}`;
}

export function buildPairingUrl(origin: string, inviteCode: string, rawKeyBytes: Uint8Array): string {
  const cleanOrigin = origin.replace(/\/+$/g, '');
  return `${cleanOrigin}/#pair=${buildPairingPayload(inviteCode, rawKeyBytes)}`;
}

export function parsePairingInput(input: string): { inviteCode: string; keyBytes: Uint8Array } {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Paste the pairing code or link from your partner first.');
  }

  let payload = trimmed;
  const hashIdx = trimmed.indexOf('#pair=');
  if (hashIdx !== -1) {
    payload = trimmed.slice(hashIdx + '#pair='.length).split('&')[0].trim();
  } else if (trimmed.startsWith('pair=')) {
    payload = trimmed.slice('pair='.length).split('&')[0].trim();
  }

  const dotIdx = payload.indexOf('.');
  if (dotIdx <= 0 || dotIdx === payload.length - 1) {
    throw new Error('That does not look like a valid Kristance pairing code.');
  }

  const inviteCode = payload.slice(0, dotIdx).trim();
  const keyPart = payload.slice(dotIdx + 1).trim();

  if (inviteCode.length < 16 || keyPart.length < 40) {
    throw new Error('Pairing code appears truncated. Copy the full link or code and try again.');
  }

  let keyBytes: Uint8Array;
  try {
    keyBytes = base64UrlToBytes(keyPart);
  } catch {
    throw new Error('Could not decode the encryption key inside that pairing code.');
  }

  if (keyBytes.byteLength !== 32) {
    throw new Error('Pairing code contains an invalid encryption key.');
  }

  return { inviteCode, keyBytes };
}
