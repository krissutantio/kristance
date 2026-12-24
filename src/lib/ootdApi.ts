import { encryptBytes, encryptText } from './crypto';
import { deleteCachedMedia, putCachedMedia } from './mediaCache';
import {
  MEDIA_BUCKET,
  supabase,
  type OotdPostRow,
  type OotdReactionRow,
} from './supabase';
import { buildOotdStoragePath } from './visitOotd';

function toBlobBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function uploadEncryptedOotd(params: {
  coupleId: string;
  userId: string;
  aesKey: CryptoKey;
  blob: Blob;
  localDate: string;
  caption?: string;
}): Promise<OotdPostRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const postId = crypto.randomUUID();
  const storagePath = buildOotdStoragePath(params.coupleId, postId);
  const rawBytes = new Uint8Array(await params.blob.arrayBuffer());
  const encryptedMedia = await encryptBytes(params.aesKey, rawBytes);

  let captionCiphertext: string | null = null;
  let captionIv: string | null = null;
  const trimmedCaption = params.caption?.trim() ?? '';
  if (trimmedCaption) {
    const encryptedCaption = await encryptText(params.aesKey, trimmedCaption);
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

  const { data, error: insertErr } = await supabase
    .from('ootd_posts')
    .insert({
      id: postId,
      couple_id: params.coupleId,
      user_id: params.userId,
      local_date: params.localDate,
      storage_path: storagePath,
      media_iv: encryptedMedia.iv,
      mime_type: params.blob.type || 'image/jpeg',
      size_bytes: encryptedMedia.ciphertext.byteLength,
      caption_ciphertext: captionCiphertext,
      caption_iv: captionIv,
      is_favorite: false,
    })
    .select('*')
    .single();

  if (insertErr) {
    void supabase.storage.from(MEDIA_BUCKET).remove([storagePath]).catch(() => {});
    throw insertErr;
  }

  await putCachedMedia(storagePath, encryptedMedia.ciphertext);
  return data as OotdPostRow;
}

export async function toggleOotdFavorite(
  postId: string,
  nextFavorite: boolean,
): Promise<OotdPostRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('ootd_posts')
    .update({ is_favorite: nextFavorite })
    .eq('id', postId)
    .select('*')
    .single();
  if (error) throw error;
  return data as OotdPostRow;
}

export async function deleteOotdPost(post: OotdPostRow): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error: rmErr } = await supabase.storage.from(MEDIA_BUCKET).remove([post.storage_path]);
  if (rmErr) throw rmErr;
  await deleteCachedMedia(post.storage_path);
  const { error: delErr } = await supabase.from('ootd_posts').delete().eq('id', post.id);
  if (delErr) throw delErr;
}

export async function sendOotdReaction(params: {
  postId: string;
  coupleId: string;
  userId: string;
  aesKey: CryptoKey;
  kind: 'emoji' | 'note';
  content: string;
}): Promise<OotdReactionRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const encrypted = await encryptText(params.aesKey, params.content.trim());
  const { data, error } = await supabase
    .from('ootd_reactions')
    .insert({
      post_id: params.postId,
      couple_id: params.coupleId,
      user_id: params.userId,
      kind: params.kind,
      content_ciphertext: encrypted.ciphertext,
      content_iv: encrypted.iv,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as OotdReactionRow;
}

export async function deleteOotdReaction(reactionId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('ootd_reactions').delete().eq('id', reactionId);
  if (error) throw error;
}
