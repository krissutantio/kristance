import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPairingPayload,
  buildPairingUrl,
  computeKeyFingerprint,
  decryptBytes,
  decryptText,
  decodeRecoveryCode,
  encodeRecoveryCode,
  encryptBytes,
  encryptText,
  generateCoupleKeyBytes,
  generateInviteCode,
  importAesKey,
  parsePairingInput,
  sha256Hex,
} from '../src/lib/crypto.ts';

test('AES-GCM-256 text encrypt/decrypt round-trip with emoji & unicode', async () => {
  const rawKey = generateCoupleKeyBytes();
  const key = await importAesKey(rawKey);
  const message = 'Miss you so much! Rogers, Ellie & Bows say hi 🐢✨ — café';

  const encrypted = await encryptText(key, message);
  assert.notEqual(encrypted.ciphertext, message);
  assert.ok(encrypted.iv.length >= 16);

  const decrypted = await decryptText(key, encrypted);
  assert.equal(decrypted, message);
});

test('AES-GCM-256 binary bytes encrypt/decrypt round-trip', async () => {
  const rawKey = generateCoupleKeyBytes();
  const key = await importAesKey(rawKey);
  const sample = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42, 99]);

  const encrypted = await encryptBytes(key, sample);
  assert.ok(encrypted.ciphertext.byteLength > sample.byteLength);

  const decrypted = await decryptBytes(key, encrypted);
  assert.deepEqual(decrypted, sample);
});

test('Wrong key and tampered ciphertext fail cleanly', async () => {
  const keyA = await importAesKey(generateCoupleKeyBytes());
  const keyB = await importAesKey(generateCoupleKeyBytes());
  const encrypted = await encryptText(keyA, 'secret hello');

  await assert.rejects(() => decryptText(keyB, encrypted));

  const tampered = {
    iv: encrypted.iv,
    ciphertext: encrypted.ciphertext.slice(0, -2) + (encrypted.ciphertext.endsWith('A') ? 'BB' : 'AA'),
  };
  await assert.rejects(() => decryptText(keyA, tampered));
});

test('Key fingerprint is deterministic and formatted XXXX-XXXX', async () => {
  const rawKey = generateCoupleKeyBytes();
  const fp1 = await computeKeyFingerprint(rawKey);
  const fp2 = await computeKeyFingerprint(rawKey);
  assert.equal(fp1, fp2);
  assert.match(fp1, /^[0-9A-F]{4}-[0-9A-F]{4}$/);
});

test('Recovery code encode/decode round-trip and typo detection', async () => {
  const rawKey = generateCoupleKeyBytes();
  const code = await encodeRecoveryCode(rawKey);
  assert.ok(code.startsWith('KRIS-'));

  const decoded = await decodeRecoveryCode(code);
  assert.deepEqual(decoded, rawKey);

  // Case & whitespace insensitive
  const messy = code.toLowerCase().replace(/-/g, '  ');
  const decodedMessy = await decodeRecoveryCode(messy);
  assert.deepEqual(decodedMessy, rawKey);

  // Flip a character inside the payload -> SHA-256 checksum must catch it
  const midIdx = 12;
  const badMid = code[midIdx] === 'A' ? 'B' : 'A';
  const typoMidCode = code.slice(0, midIdx) + badMid + code.slice(midIdx + 1);
  await assert.rejects(() => decodeRecoveryCode(typoMidCode));

  // Flip the very last character -> trailing padding bit check must catch it
  const lastIdx = code.length - 1;
  const badChar = code[lastIdx] === 'A' ? 'B' : 'A';
  const typoCode = code.slice(0, lastIdx) + badChar;
  await assert.rejects(() => decodeRecoveryCode(typoCode));
});

test('Pairing URL and raw code parsing round-trip', async () => {
  const inviteCode = generateInviteCode();
  const rawKey = generateCoupleKeyBytes();

  const url = buildPairingUrl('https://kristance.pages.dev/', inviteCode, rawKey);
  assert.ok(url.startsWith('https://kristance.pages.dev/#pair='));

  const fromUrl = parsePairingInput(url);
  assert.equal(fromUrl.inviteCode, inviteCode);
  assert.deepEqual(fromUrl.keyBytes, rawKey);

  const rawPayload = buildPairingPayload(inviteCode, rawKey);
  const fromRaw = parsePairingInput(rawPayload);
  assert.equal(fromRaw.inviteCode, inviteCode);
  assert.deepEqual(fromRaw.keyBytes, rawKey);

  assert.throws(() => parsePairingInput(''));
  assert.throws(() => parsePairingInput('not-a-valid-code'));
  assert.throws(() => parsePairingInput(`${inviteCode}.short`));

  const hash = await sha256Hex(inviteCode);
  assert.equal(hash.length, 64);
});
