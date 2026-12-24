/**
 * Local IndexedDB vault storing the couple's end-to-end encryption key on the device.
 * The raw key never leaves this device except via the user's pairing QR/link or recovery code.
 */

const DB_NAME = 'kristance-vault';
const DB_VERSION = 1;
const STORE_KEYS = 'couple_keys';
const STORE_META = 'meta';
const PENDING_INVITE_KEY = 'pending_invite';

export interface StoredCoupleKey {
  coupleId: string;
  keyBytes: Uint8Array;
  fingerprint: string;
  recoverySaved: boolean;
  savedAt: string;
}

export interface StoredPendingInvite {
  inviteCode: string;
  keyBytes: Uint8Array;
  fingerprint: string;
  createdAt: string;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS, { keyPath: 'coupleId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open local key vault.'));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openVaultDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Vault storage error.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('Vault transaction error.'));
        };
      }),
  );
}

export async function saveCoupleKey(
  coupleId: string,
  keyBytes: Uint8Array,
  fingerprint: string,
  recoverySaved = false,
): Promise<StoredCoupleKey> {
  const record: StoredCoupleKey = {
    coupleId,
    keyBytes: new Uint8Array(keyBytes),
    fingerprint,
    recoverySaved,
    savedAt: new Date().toISOString(),
  };
  await runTx(STORE_KEYS, 'readwrite', (store) => store.put(record));
  return record;
}

export async function loadCoupleKey(coupleId: string): Promise<StoredCoupleKey | null> {
  const raw = (await runTx(STORE_KEYS, 'readonly', (store) => store.get(coupleId))) as
    | StoredCoupleKey
    | undefined;
  if (!raw || !raw.keyBytes) return null;
  return {
    ...raw,
    keyBytes: new Uint8Array(raw.keyBytes),
  };
}

export async function markRecoverySaved(coupleId: string): Promise<void> {
  const existing = await loadCoupleKey(coupleId);
  if (!existing) return;
  existing.recoverySaved = true;
  await runTx(STORE_KEYS, 'readwrite', (store) => store.put(existing));
}

export async function deleteCoupleKey(coupleId: string): Promise<void> {
  await runTx(STORE_KEYS, 'readwrite', (store) => store.delete(coupleId));
}

export async function savePendingInvite(invite: StoredPendingInvite): Promise<void> {
  const record: StoredPendingInvite = {
    ...invite,
    keyBytes: new Uint8Array(invite.keyBytes),
  };
  await runTx(STORE_META, 'readwrite', (store) => store.put(record, PENDING_INVITE_KEY));
}

export async function loadPendingInvite(): Promise<StoredPendingInvite | null> {
  const raw = (await runTx(STORE_META, 'readonly', (store) => store.get(PENDING_INVITE_KEY))) as
    | StoredPendingInvite
    | undefined;
  if (!raw || !raw.keyBytes) return null;
  return {
    ...raw,
    keyBytes: new Uint8Array(raw.keyBytes),
  };
}

export async function clearPendingInvite(): Promise<void> {
  await runTx(STORE_META, 'readwrite', (store) => store.delete(PENDING_INVITE_KEY));
}

export async function clearAllVaultKeys(): Promise<void> {
  await runTx(STORE_KEYS, 'readwrite', (store) => store.clear());
  await runTx(STORE_META, 'readwrite', (store) => store.clear());
}
