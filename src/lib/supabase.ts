import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface Couple {
  id: string;
  partner_a_id: string;
  partner_b_id: string | null;
  status: 'pending' | 'paired';
  invite_code_hash: string | null;
  invite_expires_at: string | null;
  key_fingerprint: string;
  next_visit_at?: string | null;
  visit_title_ciphertext?: string | null;
  visit_title_iv?: string | null;
  created_at: string;
  paired_at: string | null;
}

export interface Profile {
  id: string;
  display_name: string;
  couple_id: string | null;
  timezone: string;
  wake_hour?: number;
  sleep_hour?: number;
  prompt_mode?: 'hourly' | 'low_key';
  prompts_paused?: boolean;
  prompts_paused_until?: string | null;
  last_prompted_slot?: string | null;
  weather_city?: string | null;
  weather_lat?: number | null;
  weather_lon?: number | null;
  temp_unit?: 'F' | 'C';
  status_ciphertext?: string | null;
  status_iv?: string | null;
  status_updated_at?: string | null;
  last_checkin_push_at?: string | null;
  created_at: string;
}

export interface PartnerCheckinRow {
  id: string;
  couple_id: string;
  sender_id: string;
  payload_ciphertext: string;
  payload_iv: string;
  created_at: string;
}

export interface DailyQuestionAnswerRow {
  id: string;
  couple_id: string;
  question_date: string;
  user_id: string;
  answer_ciphertext: string;
  answer_iv: string;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: string;
  updated_at: string;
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

export interface ClipRow {
  id: string;
  couple_id: string;
  user_id: string;
  local_date: string;
  hour_slot: number;
  storage_path: string;
  media_iv: string;
  mime_type: string;
  duration_ms: number;
  size_bytes: number;
  caption_ciphertext: string | null;
  caption_iv: string | null;
  recorded_at: string;
  expires_at: string;
}

export interface ClipReactionRow {
  id: string;
  clip_id: string;
  couple_id: string;
  user_id: string;
  kind: 'emoji' | 'voice';
  emoji_ciphertext: string | null;
  emoji_iv: string | null;
  voice_storage_path: string | null;
  voice_iv: string | null;
  voice_mime_type: string | null;
  voice_duration_ms: number | null;
  voice_size_bytes: number | null;
  created_at: string;
}

export interface VisitTodoRow {
  id: string;
  couple_id: string;
  created_by: string;
  text_ciphertext: string;
  text_iv: string;
  is_done: boolean;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface OotdPostRow {
  id: string;
  couple_id: string;
  user_id: string;
  local_date: string;
  storage_path: string;
  media_iv: string;
  mime_type: string;
  size_bytes: number;
  caption_ciphertext: string | null;
  caption_iv: string | null;
  is_favorite: boolean;
  created_at: string;
  expires_at: string;
}

export interface OotdReactionRow {
  id: string;
  post_id: string;
  couple_id: string;
  user_id: string;
  kind: 'emoji' | 'note';
  content_ciphertext: string;
  content_iv: string;
  created_at: string;
}

export interface DailyTaskProgress {
  ootd: number;
  clips: number;
  feeds: number;
}

export type DailyTaskMap = Record<string, Record<string, DailyTaskProgress>>;

export type KidFedEntry = string | { level: number; at: string };

export interface PetStateRow {
  couple_id: string;
  featured_plushie: string;
  equipped_outfit: string;
  plushie_outfits?: Record<string, string> | null;
  unlocked_outfits: string[];
  food_count: number;
  total_fed: number;
  total_pets?: number;
  hearts_count?: number;
  total_hearts_earned?: number;
  care_upgrades?: Record<string, number> | null;
  last_hearts_collected_at?: string | null;
  kid_fed_at?: Record<string, KidFedEntry> | null;
  last_treat_basket_date?: string | null;
  room_theme?: string;
  unlocked_themes?: string[];
  room_decor?: string[];
  unlocked_decor?: string[];
  clip_reward_count: number;
  daily_tasks?: DailyTaskMap | null;
  streak_days?: number;
  best_streak_days?: number;
  last_streak_date?: string | null;
  last_fed_at: string | null;
  last_activity_at: string;
  last_bonus_date: string | null;
  updated_at: string;
}

export interface DoodleRow {
  id: string;
  couple_id: string;
  author_id: string;
  payload_ciphertext: string;
  payload_iv: string;
  is_favorite: boolean;
  created_at: string;
  expires_at: string;
}

export interface MemoryPinRow {
  id: string;
  couple_id: string;
  created_by: string;
  kind: 'visited' | 'dream';
  payload_ciphertext: string;
  payload_iv: string;
  created_at: string;
  updated_at: string;
}

export interface WatchQueueRow {
  id: string;
  couple_id: string;
  created_by: string;
  media_type: 'movie' | 'show' | 'music' | 'podcast' | 'video';
  status: 'queued' | 'in_progress' | 'done';
  payload_ciphertext: string;
  payload_iv: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PartnerWeeklyStatRow {
  couple_id: string;
  week_key: string;
  user_id: string;
  cuddles: number;
  feeds: number;
  clips: number;
  ootds: number;
  questions: number;
  doodles: number;
  checkins: number;
  updated_at: string;
}

export const MEDIA_BUCKET = 'couple-media';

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
