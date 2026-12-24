import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface Couple {
  id: string;
  partner_a_id: string;
  partner_b_id: string | null;
  status: 'pending' | 'paired';
  invite_code_hash: string | null;
  invite_expires_at: string | null;
  key_fingerprint: string;
  created_at: string;
  paired_at: string | null;
}

export interface Profile {
  id: string;
  display_name: string;
  couple_id: string | null;
  timezone: string;
  created_at: string;
}

export interface EncryptedPing {
  id: string;
  couple_id: string;
  sender_id: string;
  ciphertext: string;
  iv: string;
  created_at: string;
}

export interface SignupStatus {
  signups_open: boolean;
  user_count: number;
  is_paired: boolean;
}

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false, // We use URL hash fragments exclusively for E2EE pairing keys!
      },
    })
  : null;

/**
 * Unwraps Supabase PostgrestError plain objects ({ message, code }) as well as standard Errors.
 */
export function formatError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    return err.message || fallback;
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const obj = err as { message?: unknown; code?: unknown };
    if (typeof obj.message === 'string' && obj.message.trim()) {
      const code = typeof obj.code === 'string' && obj.code.trim() ? ` (code: ${obj.code})` : '';
      return `${obj.message}${code}`;
    }
  }
  return fallback;
}
