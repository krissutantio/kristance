import { encryptText } from './crypto';
import {
  encodeMemoryPinPayload,
  type MemoryPinKind,
  type MemoryPinPayload,
} from './memoryMap';
import { notifyPartnerActivity } from './pushApi';
import { supabase, type MemoryPinRow } from './supabase';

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

export async function deleteMemoryPin(pinId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('memory_pins').delete().eq('id', pinId);
  if (error) throw error;
}
