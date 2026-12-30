import { encryptText } from './crypto';
import { encodeDoodlePayload, type DoodlePayload } from './doodle';
import { notifyPartnerActivity } from './pushApi';
import { supabase, type DoodleRow } from './supabase';

export async function fetchDoodles(coupleId: string, limit = 30): Promise<DoodleRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('doodles')
    .select('*')
    .eq('couple_id', coupleId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as DoodleRow[];
}

export async function saveEncryptedDoodle(params: {
  coupleId: string;
  authorId: string;
  payload: DoodlePayload;
  aesKey: CryptoKey;
}): Promise<DoodleRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const raw = encodeDoodlePayload(params.payload);
  const encrypted = await encryptText(params.aesKey, raw);

  const { data, error } = await supabase
    .from('doodles')
    .insert({
      couple_id: params.coupleId,
      author_id: params.authorId,
      payload_ciphertext: encrypted.ciphertext,
      payload_iv: encrypted.iv,
      is_favorite: false,
    })
    .select('*')
    .single();
  if (error) throw error;

  void notifyPartnerActivity('doodle');
  return data as DoodleRow;
}

export async function updateDoodlePayload(params: {
  doodleId: string;
  payload: DoodlePayload;
  aesKey: CryptoKey;
}): Promise<DoodleRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const raw = encodeDoodlePayload(params.payload);
  const encrypted = await encryptText(params.aesKey, raw);

  const { data, error } = await supabase
    .from('doodles')
    .update({
      payload_ciphertext: encrypted.ciphertext,
      payload_iv: encrypted.iv,
    })
    .eq('id', params.doodleId)
    .select('*')
    .single();
  if (error) throw error;
  return data as DoodleRow;
}

export async function toggleDoodleFavorite(
  doodleId: string,
  isFavorite: boolean,
): Promise<DoodleRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('doodles')
    .update({ is_favorite: isFavorite })
    .eq('id', doodleId)
    .select('*')
    .single();
  if (error) throw error;
  return data as DoodleRow;
}

export async function deleteDoodle(doodleId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('doodles').delete().eq('id', doodleId);
  if (error) throw error;
}
