import { supabase, type PartnerWeeklyStatRow } from './supabase';
import { getUtcWeekKey, type WeeklyStatCounts } from './weeklyStats';

export async function fetchCoupleWeeklyStats(coupleId: string): Promise<PartnerWeeklyStatRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('partner_weekly_stats')
    .select('*')
    .eq('couple_id', coupleId)
    .order('week_key', { ascending: false })
    .limit(52);
  if (error) throw error;
  return (data ?? []) as PartnerWeeklyStatRow[];
}

/**
 * Best-effort atomic increment for the signed-in partner's current UTC week row.
 * Never throws or blocks primary user actions if offline or if migration 017 is pending.
 */
export async function trackWeeklyStat(
  _coupleId: string,
  delta: Partial<WeeklyStatCounts>,
): Promise<PartnerWeeklyStatRow | null> {
  if (!supabase) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const p_cuddles = Math.max(0, Math.floor(delta.cuddles ?? 0));
  const p_feeds = Math.max(0, Math.floor(delta.feeds ?? 0));
  const p_clips = Math.max(0, Math.floor(delta.clips ?? 0));
  const p_ootds = Math.max(0, Math.floor(delta.ootds ?? 0));
  const p_questions = Math.max(0, Math.floor(delta.questions ?? 0));
  const p_doodles = Math.max(0, Math.floor(delta.doodles ?? 0));
  const p_checkins = Math.max(0, Math.floor(delta.checkins ?? 0));

  if (
    p_cuddles === 0 &&
    p_feeds === 0 &&
    p_clips === 0 &&
    p_ootds === 0 &&
    p_questions === 0 &&
    p_doodles === 0 &&
    p_checkins === 0
  ) {
    return null;
  }

  try {
    const { data, error } = await supabase.rpc('increment_weekly_stat', {
      p_week_key: getUtcWeekKey(),
      p_cuddles,
      p_feeds,
      p_clips,
      p_ootds,
      p_questions,
      p_doodles,
      p_checkins,
    });
    if (error) return null;
    return (data as PartnerWeeklyStatRow) ?? null;
  } catch {
    return null;
  }
}
