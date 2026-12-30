import { buildCapsulePhotoStoragePath, encodeCapsulePayload, type OpenWhenCapsulePayload } from './capsules';
import { evictMemoryByPath } from './clipsApi';
import { encryptBytes, encryptText } from './crypto';
import { compressImageToJpeg } from './imageCompress';
import { deleteCachedMedia, putCachedMedia } from './mediaCache';
import { notifyPartnerActivity } from './pushApi';
import { MEDIA_BUCKET, supabase, type EncryptedPing } from './supabase';

function toBlobBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function fetchCapsuleRows(coupleId: string): Promise<EncryptedPing[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('encrypted_pings')
    .select('*')
    .eq('couple_id', coupleId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as EncryptedPing[];
}

export async function createCapsule(params: {
  coupleId: string;
  senderId: string;
  payload: OpenWhenCapsulePayload;
  photoFile?: File | null;
  aesKey: CryptoKey;
}): Promise<EncryptedPing> {
  if (!supabase) throw new Error('Supabase is not configured.');

  let finalPayload: OpenWhenCapsulePayload = { ...params.payload };
  let uploadedPath: string | null = null;

  if (params.photoFile) {
    const compressed = await compressImageToJpeg(params.photoFile, 1080);
    const rawBytes = new Uint8Array(await compressed.blob.arrayBuffer());
    const encryptedPhoto = await encryptBytes(params.aesKey, rawBytes);
    const storagePath = buildCapsulePhotoStoragePath(params.coupleId, crypto.randomUUID());

    const encryptedBlob = new Blob([toBlobBuffer(encryptedPhoto.ciphertext)], {
      type: 'application/octet-stream',
    });

    const { error: uploadErr } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(storagePath, encryptedBlob, {
        contentType: 'application/octet-stream',
        upsert: false,
      });
    if (uploadErr) throw uploadErr;

    uploadedPath = storagePath;
    await putCachedMedia(storagePath, encryptedPhoto.ciphertext);

    finalPayload = {
      ...finalPayload,
      photoPath: storagePath,
      photoIv: encryptedPhoto.iv,
      photoMime: compressed.blob.type || 'image/jpeg',
    };
  }

  const encrypted = await encryptText(params.aesKey, encodeCapsulePayload(finalPayload));
  const { data, error } = await supabase
    .from('encrypted_pings')
    .insert({
      couple_id: params.coupleId,
      sender_id: params.senderId,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
    })
    .select('*')
    .single();

  if (error) {
    if (uploadedPath) {
      void supabase.storage.from(MEDIA_BUCKET).remove([uploadedPath]).catch(() => {});
      evictMemoryByPath(uploadedPath);
      void deleteCachedMedia(uploadedPath).catch(() => {});
    }
    throw error;
  }

  void notifyPartnerActivity('capsule');
  return data as EncryptedPing;
}

export async function deleteCapsule(params: {
  id: string;
  photoPath?: string;
}): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (params.photoPath) {
    try {
      await supabase.storage.from(MEDIA_BUCKET).remove([params.photoPath]);
    } catch {
      // Best-effort cleanup
    }
    evictMemoryByPath(params.photoPath);
    await deleteCachedMedia(params.photoPath);
  }
  const { error } = await supabase.from('encrypted_pings').delete().eq('id', params.id);
  if (error) throw error;
}

function openedStorageKey(coupleId: string): string {
  return `kristance_opened_capsules:${coupleId}`;
}

export function readLocalOpenedCapsuleIds(coupleId: string): string[] {
  try {
    const raw = window.localStorage.getItem(openedStorageKey(coupleId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

export function addLocalOpenedCapsuleId(coupleId: string, capsuleId: string): string[] {
  const existing = readLocalOpenedCapsuleIds(coupleId);
  if (existing.includes(capsuleId)) return existing;
  const next = [...existing, capsuleId].slice(-100);
  try {
    window.localStorage.setItem(openedStorageKey(coupleId), JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
