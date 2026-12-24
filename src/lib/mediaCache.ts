/**
 * Encrypted local media cache in IndexedDB to stay comfortably inside Supabase's
 * 5 GB/month free bandwidth limit. Stores ciphertext bytes only (decrypted in memory on view).
 */

const CACHE_DB_NAME = 'kristance-media-cache';
const CACHE_DB_VERSION = 1;
const STORE_BLOBS = 'blobs';
const MAX_CACHE_BYTES = 80 * 1024 * 1024; // 80 MB LRU cap

interface CachedMediaRecord {
  storagePath: string;
  encryptedBytes: Uint8Array;
  sizeBytes: number;
  lastAccessedAt: number;
}

export interface MediaCacheStats {
  count: number;
  totalBytes: number;
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'storagePath' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open media cache.'));
  });
}

function runCacheTx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openCacheDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_BLOBS, mode);
        const store = tx.objectStore(STORE_BLOBS);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Media cache error.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('Media cache transaction error.'));
        };
      }),
  );
}

export async function getCachedMedia(storagePath: string): Promise<Uint8Array | null> {
  try {
    const raw = (await runCacheTx('readonly', (store) => store.get(storagePath))) as
      | CachedMediaRecord
      | undefined;
    if (!raw || !raw.encryptedBytes) return null;

    const bytes = new Uint8Array(raw.encryptedBytes);
    // Touch LRU timestamp asynchronously
    void runCacheTx('readwrite', (store) =>
      store.put({
        ...raw,
        encryptedBytes: bytes,
        lastAccessedAt: Date.now(),
      }),
    ).catch(() => {});

    return bytes;
  } catch {
    return null;
  }
}

async function pruneCacheIfNeeded(): Promise<void> {
  try {
    const all = (await runCacheTx('readonly', (store) => store.getAll())) as CachedMediaRecord[];
    let total = all.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
    if (total <= MAX_CACHE_BYTES) return;

    const sortedOldestFirst = [...all].sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
    const toDelete: string[] = [];
    for (const item of sortedOldestFirst) {
      if (total <= MAX_CACHE_BYTES * 0.85) break;
      toDelete.push(item.storagePath);
      total -= item.sizeBytes || 0;
    }

    if (toDelete.length === 0) return;

    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readwrite');
      const store = tx.objectStore(STORE_BLOBS);
      for (const key of toDelete) {
        store.delete(key);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Cache pruning error.'));
      };
    });
  } catch {
    // Cache pruning is best-effort only
  }
}

export async function putCachedMedia(
  storagePath: string,
  encryptedBytes: Uint8Array,
): Promise<void> {
  try {
    const copy = new Uint8Array(encryptedBytes);
    const record: CachedMediaRecord = {
      storagePath,
      encryptedBytes: copy,
      sizeBytes: copy.byteLength,
      lastAccessedAt: Date.now(),
    };
    await runCacheTx('readwrite', (store) => store.put(record));
    await pruneCacheIfNeeded();
  } catch {
    // Cache writes are best-effort; never fail upload/view if quota is tight
  }
}

export async function deleteCachedMedia(storagePath: string): Promise<void> {
  try {
    await runCacheTx('readwrite', (store) => store.delete(storagePath));
  } catch {
    // Best-effort cleanup
  }
}

export async function clearMediaCache(): Promise<void> {
  try {
    await runCacheTx('readwrite', (store) => store.clear());
  } catch {
    // Best-effort cleanup
  }
}

export async function getMediaCacheStats(): Promise<MediaCacheStats> {
  try {
    const all = (await runCacheTx('readonly', (store) => store.getAll())) as CachedMediaRecord[];
    const totalBytes = all.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
    return { count: all.length, totalBytes };
  } catch {
    return { count: 0, totalBytes: 0 };
  }
}
