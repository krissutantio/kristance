import { decryptBytes, encryptBytes, encryptText } from './crypto';
import { deleteCachedMedia, getCachedMedia, putCachedMedia } from './mediaCache';
import { MEDIA_BUCKET, supabase, type ClipReactionRow, type ClipRow } from './supabase';
import { buildClipStoragePath, buildVoiceStoragePath } from './timeline';

function toBlobBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export interface UploadEncryptedClipParams {
  coupleId: string;
  userId: string;
  aesKey: CryptoKey;
  blob: Blob;
  mimeType: string;
  durationMs: number;
  localDate: string;
  hourSlot: number;
  caption?: string;
}

export async function uploadEncryptedClip({
  coupleId,
  userId,
  aesKey,
  blob,
  mimeType,
  durationMs,
  localDate,
  hourSlot,
  caption,
}: UploadEncryptedClipParams): Promise<ClipRow> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const clipId = crypto.randomUUID();
  const storagePath = buildClipStoragePath(coupleId, clipId);

  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  const encryptedMedia = await encryptBytes(aesKey, rawBytes);

  let captionCiphertext: string | null = null;
  let captionIv: string | null = null;
  const trimmedCaption = caption?.trim() ?? '';
  if (trimmedCaption) {
    const encryptedCaption = await encryptText(aesKey, trimmedCaption);
    captionCiphertext = encryptedCaption.ciphertext;
    captionIv = encryptedCaption.iv;
  }

  const encryptedBlob = new Blob([toBlobBuffer(encryptedMedia.ciphertext)], {
    type: 'application/octet-stream',
  });

  const { error: uploadErr } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, encryptedBlob, {
      contentType: 'application/octet-stream',
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  const insertPayload = {
    id: clipId,
    couple_id: coupleId,
    user_id: userId,
    local_date: localDate,
    hour_slot: hourSlot,
    storage_path: storagePath,
    media_iv: encryptedMedia.iv,
    mime_type: mimeType || 'video/mp4',
    duration_ms: Math.max(100, Math.round(durationMs)),
    size_bytes: encryptedMedia.ciphertext.byteLength,
    caption_ciphertext: captionCiphertext,
    caption_iv: captionIv,
  };

  let { data, error: insertErr } = await supabase
    .from('clips')
    .insert(insertPayload)
    .select('*')
    .single();

  // If the same (couple_id, user_id, local_date, hour_slot) already exists (e.g. retaking a slot
  // or waking across midnight), cleanly replace the previous clip instead of throwing a 23505 error.
  if (insertErr && (insertErr as { code?: string }).code === '23505') {
    const { data: existing } = await supabase
      .from('clips')
      .select('id, storage_path')
      .eq('couple_id', coupleId)
      .eq('user_id', userId)
      .eq('local_date', localDate)
      .eq('hour_slot', hourSlot)
      .maybeSingle();

    if (existing?.id) {
      const { error: delErr } = await supabase.from('clips').delete().eq('id', existing.id);
      if (!delErr) {
        if (existing.storage_path) {
          void supabase.storage.from(MEDIA_BUCKET).remove([existing.storage_path]).catch(() => {});
          evictMemoryByPath(existing.storage_path);
          void deleteCachedMedia(existing.storage_path).catch(() => {});
        }
        const retry = await supabase
          .from('clips')
          .insert(insertPayload)
          .select('*')
          .single();
        data = retry.data;
        insertErr = retry.error;
      }
    }
  }

  if (insertErr) {
    // Clean up orphaned ciphertext object if DB row insert fails
    void supabase.storage.from(MEDIA_BUCKET).remove([storagePath]).catch(() => {});
    throw insertErr;
  }

  // Cache encrypted bytes locally so the uploader never re-downloads their own clip
  await putCachedMedia(storagePath, encryptedMedia.ciphertext);

  return data as ClipRow;
}

export interface LoadDecryptedMediaParams {
  storagePath: string;
  iv: string;
  mimeType: string;
  aesKey: CryptoKey;
}

const MAX_MEM_BLOBS = 16;
const memoryBlobCache = new Map<string, Blob>();

function memoryKey(storagePath: string, iv: string): string {
  return `${storagePath}:${iv}`;
}

function getMemoryBlob(storagePath: string, iv: string): Blob | null {
  const key = memoryKey(storagePath, iv);
  const hit = memoryBlobCache.get(key);
  if (!hit) return null;
  // Refresh LRU position
  memoryBlobCache.delete(key);
  memoryBlobCache.set(key, hit);
  return hit;
}

function setMemoryBlob(storagePath: string, iv: string, blob: Blob): void {
  const key = memoryKey(storagePath, iv);
  memoryBlobCache.delete(key);
  memoryBlobCache.set(key, blob);
  while (memoryBlobCache.size > MAX_MEM_BLOBS) {
    const oldestKey = memoryBlobCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryBlobCache.delete(oldestKey);
  }
}

export function evictMemoryByPath(storagePath: string): void {
  const prefix = `${storagePath}:`;
  for (const key of [...memoryBlobCache.keys()]) {
    if (key.startsWith(prefix)) {
      memoryBlobCache.delete(key);
    }
  }
}

export function clearMemoryMediaCache(): void {
  memoryBlobCache.clear();
}

export async function loadDecryptedMediaBlob({
  storagePath,
  iv,
  mimeType,
  aesKey,
}: LoadDecryptedMediaParams): Promise<{ blob: Blob; fromCache: boolean }> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const memHit = getMemoryBlob(storagePath, iv);
  if (memHit) {
    return { blob: memHit, fromCache: true };
  }

  let ciphertext = await getCachedMedia(storagePath);
  let fromCache = true;

  if (!ciphertext) {
    fromCache = false;
    const { data, error } = await supabase.storage.from(MEDIA_BUCKET).download(storagePath);
    if (error) throw error;
    ciphertext = new Uint8Array(await data.arrayBuffer());
    await putCachedMedia(storagePath, ciphertext);
  }

  const plainBytes = await decryptBytes(aesKey, { ciphertext, iv });
  const blob = new Blob([toBlobBuffer(plainBytes)], { type: mimeType });
  setMemoryBlob(storagePath, iv, blob);
  return { blob, fromCache };
}

/**
 * Best-effort background cache warmer for encrypted media objects (bounded concurrency).
 */
export async function warmMediaCache(storagePaths: string[], concurrency = 3): Promise<void> {
  if (!supabase) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const unique = [...new Set(storagePaths.filter((p) => Boolean(p && p.trim())))];
  if (unique.length === 0) return;

  let cursor = 0;
  const workerCount = Math.min(Math.max(1, concurrency), unique.length);

  const worker = async () => {
    while (cursor < unique.length) {
      const path = unique[cursor++];
      try {
        const existing = await getCachedMedia(path);
        if (existing) continue;
        const { data, error } = await supabase!.storage.from(MEDIA_BUCKET).download(path);
        if (error || !data) continue;
        const ciphertext = new Uint8Array(await data.arrayBuffer());
        await putCachedMedia(path, ciphertext);
      } catch {
        // Best-effort warming only; never interrupt UI flows
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}

export async function deleteClipAndMedia(
  clip: ClipRow,
  reactions: ClipReactionRow[],
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const paths = [clip.storage_path];
  for (const r of reactions) {
    if (r.voice_storage_path) {
      paths.push(r.voice_storage_path);
    }
  }

  const { error: removeErr } = await supabase.storage.from(MEDIA_BUCKET).remove(paths);
  if (removeErr) throw removeErr;

  await Promise.all(
    paths.map((p) => {
      evictMemoryByPath(p);
      return deleteCachedMedia(p);
    }),
  );

  const { error: delErr } = await supabase.from('clips').delete().eq('id', clip.id);
  if (delErr) throw delErr;
}

export interface SendEmojiReactionParams {
  clipId: string;
  coupleId: string;
  userId: string;
  aesKey: CryptoKey;
  emoji: string;
}

export async function sendEmojiReaction({
  clipId,
  coupleId,
  userId,
  aesKey,
  emoji,
}: SendEmojiReactionParams): Promise<ClipReactionRow> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const encrypted = await encryptText(aesKey, emoji);
  const { data, error } = await supabase
    .from('clip_reactions')
    .insert({
      clip_id: clipId,
      couple_id: coupleId,
      user_id: userId,
      kind: 'emoji',
      emoji_ciphertext: encrypted.ciphertext,
      emoji_iv: encrypted.iv,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as ClipReactionRow;
}

export interface SendVoiceReactionParams {
  clipId: string;
  coupleId: string;
  userId: string;
  aesKey: CryptoKey;
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export async function sendVoiceReaction({
  clipId,
  coupleId,
  userId,
  aesKey,
  blob,
  mimeType,
  durationMs,
}: SendVoiceReactionParams): Promise<ClipReactionRow> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const reactionId = crypto.randomUUID();
  const storagePath = buildVoiceStoragePath(coupleId, reactionId);
  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  const encrypted = await encryptBytes(aesKey, rawBytes);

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

  const { data, error: insertErr } = await supabase
    .from('clip_reactions')
    .insert({
      id: reactionId,
      clip_id: clipId,
      couple_id: coupleId,
      user_id: userId,
      kind: 'voice',
      voice_storage_path: storagePath,
      voice_iv: encrypted.iv,
      voice_mime_type: mimeType || 'audio/mp4',
      voice_duration_ms: Math.max(100, Math.round(durationMs)),
      voice_size_bytes: encrypted.ciphertext.byteLength,
    })
    .select('*')
    .single();

  if (insertErr) {
    void supabase.storage.from(MEDIA_BUCKET).remove([storagePath]).catch(() => {});
    throw insertErr;
  }

  await putCachedMedia(storagePath, encrypted.ciphertext);
  return data as ClipReactionRow;
}

export async function deleteReaction(reaction: ClipReactionRow): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  if (reaction.voice_storage_path) {
    await supabase.storage.from(MEDIA_BUCKET).remove([reaction.voice_storage_path]);
    evictMemoryByPath(reaction.voice_storage_path);
    await deleteCachedMedia(reaction.voice_storage_path);
  }

  const { error } = await supabase.from('clip_reactions').delete().eq('id', reaction.id);
  if (error) throw error;
}

export async function fetchClipsInDateRange(
  coupleId: string,
  startDate: string,
  endDate: string,
): Promise<ClipRow[]> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }
  const lo = startDate <= endDate ? startDate : endDate;
  const hi = startDate <= endDate ? endDate : startDate;
  const { data, error } = await supabase
    .from('clips')
    .select('*')
    .eq('couple_id', coupleId)
    .gte('local_date', lo)
    .lte('local_date', hi)
    .order('recorded_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ClipRow[];
}
