import { evictMemoryByPath } from './clipsApi';
import { encryptBytes, encryptText } from './crypto';
import { compressImageToJpeg } from './imageCompress';
import { deleteCachedMedia, putCachedMedia } from './mediaCache';
import {
  buildMemoryPhotoStoragePath,
  encodeMemoryPinPayload,
  type MemoryPinKind,
  type MemoryPinPayload,
} from './memoryMap';
import { notifyPartnerActivity } from './pushApi';
import { MEDIA_BUCKET, supabase, type MemoryPinRow } from './supabase';

function toBlobBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export interface UploadedMemoryPhoto {
  photoPath: string;
  photoIv: string;
  photoMime: string;
}

/**
 * Compresses, encrypts (AES-GCM-256), and uploads a single keepsake photo per pin.
 * Uses a fresh UUID path with upsert:false because couple-media RLS grants
 * SELECT, INSERT, and DELETE (not UPDATE).
 */
export async function uploadMemoryPinPhoto(params: {
  coupleId: string;
  file: File;
  aesKey: CryptoKey;
}): Promise<UploadedMemoryPhoto> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const compressed = await compressImageToJpeg(params.file, 1080);
  const rawBytes = new Uint8Array(await compressed.blob.arrayBuffer());
  const encrypted = await encryptBytes(params.aesKey, rawBytes);
  const storagePath = buildMemoryPhotoStoragePath(params.coupleId, crypto.randomUUID());

  const encryptedBlob = new Blob([toBlobBuffer(encrypted.ciphertext)], {
    type: 'application/octet-stream',
  });

  const { error: uploadErr } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, encryptedBlob, {
      contentType: 'application/octet-stream',
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  await putCachedMedia(storagePath, encrypted.ciphertext);
  return {
    photoPath: storagePath,
    photoIv: encrypted.iv,
    photoMime: compressed.blob.type || 'image/jpeg',
  };
}

/**
 * Best-effort removal of an encrypted memory pin photo from Storage + local caches.
 */
export async function removeMemoryPinPhoto(photoPath: string): Promise<void> {
  if (!photoPath) return;
  if (supabase) {
    try {
      await supabase.storage.from(MEDIA_BUCKET).remove([photoPath]);
    } catch {
      // Best-effort cleanup; never block UI if object is already missing
    }
  }
  evictMemoryByPath(photoPath);
  await deleteCachedMedia(photoPath);
}

export async function fetchMemoryPins(coupleId: string): Promise<MemoryPinRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('memory_pins')
    .select('*')
    .eq('couple_id', coupleId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as MemoryPinRow[];
}

export async function createMemoryPin(params: {
  coupleId: string;
  userId: string;
  kind: MemoryPinKind;
  payload: MemoryPinPayload;
  aesKey: CryptoKey;
}): Promise<MemoryPinRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const encrypted = await encryptText(params.aesKey, encodeMemoryPinPayload(params.payload));

  const { data, error } = await supabase
    .from('memory_pins')
    .insert({
      couple_id: params.coupleId,
      created_by: params.userId,
      kind: params.kind,
      payload_ciphertext: encrypted.ciphertext,
      payload_iv: encrypted.iv,
    })
    .select('*')
    .single();
  if (error) throw error;

  void notifyPartnerActivity('memory_map');
  return data as MemoryPinRow;
}

export async function updateMemoryPin(params: {
  pinId: string;
  kind: MemoryPinKind;
  payload: MemoryPinPayload;
  aesKey: CryptoKey;
}): Promise<MemoryPinRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const encrypted = await encryptText(params.aesKey, encodeMemoryPinPayload(params.payload));

  const { data, error } = await supabase
    .from('memory_pins')
    .update({
      kind: params.kind,
      payload_ciphertext: encrypted.ciphertext,
      payload_iv: encrypted.iv,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.pinId)
    .select('*')
    .single();
  if (error) throw error;
  return data as MemoryPinRow;
}

export async function deleteMemoryPin(pinId: string, photoPath?: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (photoPath) {
    await removeMemoryPinPhoto(photoPath);
  }
  const { error } = await supabase.from('memory_pins').delete().eq('id', pinId);
  if (error) throw error;
}
