import { encryptText } from './crypto';
import { notifyPartnerActivity } from './pushApi';
import { supabase, type WatchQueueRow } from './supabase';
import {
  encodeWatchQueuePayload,
  type WatchMediaType,
  type WatchQueuePayload,
  type WatchQueueStatus,
} from './watchQueue';

export async function fetchWatchQueueItems(coupleId: string): Promise<WatchQueueRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('watch_queue_items')
    .select('*')
    .eq('couple_id', coupleId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as WatchQueueRow[];
}

export async function createWatchQueueItem(params: {
  coupleId: string;
  userId: string;
  mediaType: WatchMediaType;
  status: WatchQueueStatus;
  payload: WatchQueuePayload;
  aesKey: CryptoKey;
}): Promise<WatchQueueRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const encrypted = await encryptText(params.aesKey, encodeWatchQueuePayload(params.payload));
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('watch_queue_items')
    .insert({
      couple_id: params.coupleId,
      created_by: params.userId,
      media_type: params.mediaType,
      status: params.status,
      payload_ciphertext: encrypted.ciphertext,
      payload_iv: encrypted.iv,
      completed_at: params.status === 'done' ? nowIso : null,
      updated_at: nowIso,
    })
    .select('*')
    .single();
  if (error) throw error;

  void notifyPartnerActivity('watch_queue');
  return data as WatchQueueRow;
}

export async function updateWatchQueueItem(params: {
  itemId: string;
  mediaType: WatchMediaType;
  status: WatchQueueStatus;
  payload: WatchQueuePayload;
  completedAt?: string | null;
  aesKey: CryptoKey;
}): Promise<WatchQueueRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const encrypted = await encryptText(params.aesKey, encodeWatchQueuePayload(params.payload));
  const nowIso = new Date().toISOString();
  const nextCompletedAt =
    params.status === 'done' ? (params.completedAt || nowIso) : null;

  const { data, error } = await supabase
    .from('watch_queue_items')
    .update({
      media_type: params.mediaType,
      status: params.status,
      payload_ciphertext: encrypted.ciphertext,
      payload_iv: encrypted.iv,
      completed_at: nextCompletedAt,
      updated_at: nowIso,
    })
    .eq('id', params.itemId)
    .select('*')
    .single();
  if (error) throw error;
  return data as WatchQueueRow;
}

export async function deleteWatchQueueItem(itemId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('watch_queue_items').delete().eq('id', itemId);
  if (error) throw error;
}
