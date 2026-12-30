/**
 * Pure Keepsake Visit Video reel helpers (zero DOM dependencies).
 */
import { shiftLocalDate } from './timeline.ts';

export const MAX_REEL_CLIPS = 30;
export const REEL_RANGE_PRESETS = ['7d', '14d', '30d', 'custom'] as const;
export type ReelRangePreset = (typeof REEL_RANGE_PRESETS)[number];

export function computePresetDateRange(
  preset: '7d' | '14d' | '30d',
  anchorDate: string,
): { startDate: string; endDate: string } {
  const spanDays = preset === '7d' ? 6 : preset === '14d' ? 13 : 29;
  return {
    startDate: shiftLocalDate(anchorDate, -spanDays),
    endDate: anchorDate,
  };
}

export interface ReelClipLike {
  local_date: string;
  hour_slot: number;
  recorded_at: string;
  duration_ms?: number;
}

export function filterAndSortReelClips<T extends ReelClipLike>(
  clips: T[],
  startDate: string,
  endDate: string,
  maxClips = MAX_REEL_CLIPS,
): T[] {
  const lo = startDate <= endDate ? startDate : endDate;
  const hi = startDate <= endDate ? endDate : startDate;

  const filtered = clips.filter((c) => c.local_date >= lo && c.local_date <= hi);
  filtered.sort((a, b) => {
    if (a.local_date !== b.local_date) return a.local_date < b.local_date ? -1 : 1;
    if (a.hour_slot !== b.hour_slot) return a.hour_slot - b.hour_slot;
    const ta = Date.parse(a.recorded_at) || 0;
    const tb = Date.parse(b.recorded_at) || 0;
    return ta - tb;
  });

  if (maxClips <= 0 || filtered.length <= maxClips) return filtered;
  return filtered.slice(filtered.length - maxClips);
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatReelDateRange(startDate: string, endDate: string): string {
  const lo = startDate <= endDate ? startDate : endDate;
  const hi = startDate <= endDate ? endDate : startDate;
  if (lo === hi) return formatShortDate(lo);
  return `${formatShortDate(lo)} – ${formatShortDate(hi)}`;
}

export interface ReelStats {
  count: number;
  totalDurationSec: number;
  myCount: number;
  partnerCount: number;
  uniqueDays: number;
}

export function computeReelStats(
  clips: Array<{ user_id: string; duration_ms: number; local_date: string }>,
  myUserId: string,
): ReelStats {
  const days = new Set<string>();
  let totalMs = 0;
  let myCount = 0;
  let partnerCount = 0;

  for (const clip of clips) {
    days.add(clip.local_date);
    totalMs += Math.max(0, Number.isFinite(clip.duration_ms) ? clip.duration_ms : 0);
    if (clip.user_id === myUserId) myCount += 1;
    else partnerCount += 1;
  }

  return {
    count: clips.length,
    totalDurationSec: Math.round(totalMs / 1000),
    myCount,
    partnerCount,
    uniqueDays: days.size,
  };
}

export function buildReelFilename(title: string, startDate: string, ext: string): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'kristance-reel';
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : 'keepsake';
  const cleanExt = ext.replace(/^\.+/, '').toLowerCase() || 'mp4';
  return `${slug}-${cleanDate}.${cleanExt}`;
}
