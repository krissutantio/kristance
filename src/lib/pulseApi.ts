import { encryptText } from './crypto';
import { encodeCheckinPayload, type CheckinKind } from './pulse';
import { notifyPartnerActivity } from './pushApi';
import { supabase, type PartnerCheckinRow, type Profile } from './supabase';

export async function updateMyCozyStatus(params: {
  userId: string;
  text: string;
  aesKey: CryptoKey;
}): Promise<Profile> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const trimmed = params.text.trim().slice(0, 48);

  if (!trimmed) {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        status_ciphertext: null,
        status_iv: null,
        status_updated_at: null,
      })
      .eq('id', params.userId)
      .select('*')
      .single();
    if (error) throw error;
    return data as Profile;
  }

  const encrypted = await encryptText(params.aesKey, trimmed);
  const { data, error } = await supabase
    .from('profiles')
    .update({
      status_ciphertext: encrypted.ciphertext,
      status_iv: encrypted.iv,
      status_updated_at: new Date().toISOString(),
    })
    .eq('id', params.userId)
    .select('*')
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function updateMyWeatherSettings(params: {
  userId: string;
  city: string | null;
  lat: number | null;
  lon: number | null;
  tempUnit: 'F' | 'C';
  timezone?: string | null;
}): Promise<Profile> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const patch: Record<string, unknown> = {
    weather_city: params.city,
    weather_lat: params.lat,
    weather_lon: params.lon,
    temp_unit: params.tempUnit,
  };
  if (typeof params.timezone === 'string' && params.timezone.trim()) {
    patch.timezone = params.timezone.trim();
  }
  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', params.userId)
    .select('*')
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function sendPartnerCheckin(params: {
  coupleId: string;
  userId: string;
  kind: CheckinKind;
  note?: string;
  aesKey: CryptoKey;
}): Promise<PartnerCheckinRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const encoded = encodeCheckinPayload(params.kind, params.note);
  const encrypted = await encryptText(params.aesKey, encoded);

  const { data, error } = await supabase
    .from('partner_checkins')
    .insert({
      couple_id: params.coupleId,
      sender_id: params.userId,
      payload_ciphertext: encrypted.ciphertext,
      payload_iv: encrypted.iv,
    })
    .select('*')
    .single();

  if (error) throw error;
  void notifyPartnerActivity('check_in', params.kind);
  return data as PartnerCheckinRow;
}

export async function fetchRecentCheckins(coupleId: string): Promise<PartnerCheckinRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('partner_checkins')
    .select('*')
    .eq('couple_id', coupleId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []) as PartnerCheckinRow[];
}
