/**
 * Pure helpers, sanitization, sorting, filtering, and E2EE payload codec
 * for the Kristance Shared Watch / Listen Queue. Zero DOM dependencies.
 */

export type WatchMediaType = 'movie' | 'show' | 'music' | 'podcast' | 'video';
export type WatchQueueStatus = 'queued' | 'in_progress' | 'done';
export type WatchQueueFilterTab = 'queue' | 'done' | 'all';

export interface WatchQueuePayload {
  v: 1;
  title: string;
  note?: string;
  link?: string;
  platform?: string;
  progress?: string;
  ratings?: Record<string, number>;
}

export interface WatchMediaOption {
  id: WatchMediaType;
  label: string;
  plural: string;
  verb: string;
}

export const WATCH_MEDIA_OPTIONS: WatchMediaOption[] = [
  { id: 'movie', label: 'Movie', plural: 'Movies', verb: 'Watch' },
  { id: 'show', label: 'Show', plural: 'Shows', verb: 'Watch' },
  { id: 'music', label: 'Music', plural: 'Music', verb: 'Listen' },
  { id: 'podcast', label: 'Podcast', plural: 'Podcasts', verb: 'Listen' },
  { id: 'video', label: 'Video', plural: 'Videos', verb: 'Watch' },
];

export const WATCH_PLATFORM_PRESETS = [
  'Netflix',
  'Spotify',
  'YouTube',
  'Apple TV',
  'Hulu',
  'Disney+',
  'Prime',
  'Crunchyroll',
  'Apple Podcasts',
];

export function getMediaOption(mediaType: WatchMediaType): WatchMediaOption {
  return WATCH_MEDIA_OPTIONS.find((opt) => opt.id === mediaType) ?? WATCH_MEDIA_OPTIONS[0];
}

export function sanitizeSafeUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim().slice(0, 300);
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return '';

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname || !parsed.hostname.includes('.')) return '';
    return parsed.toString().slice(0, 300);
  } catch {
    return '';
  }
}

export function detectPlatformFromUrl(url?: string): string {
  const safe = sanitizeSafeUrl(url);
  if (!safe) return '';
  try {
    const host = new URL(safe).hostname.toLowerCase().replace(/^www\./, '');
    if (host.includes('netflix.com')) return 'Netflix';
    if (host.includes('spotify.com')) return 'Spotify';
    if (host === 'youtu.be' || host.includes('youtube.com')) return 'YouTube';
    if (host.includes('tv.apple.com')) return 'Apple TV';
    if (host.includes('music.apple.com')) return 'Apple Music';
    if (host.includes('podcasts.apple.com')) return 'Apple Podcasts';
    if (host.includes('hulu.com')) return 'Hulu';
    if (host.includes('disneyplus.com')) return 'Disney+';
    if (host.includes('primevideo.com') || host.includes('amazon.com')) return 'Prime';
    if (host.includes('crunchyroll.com')) return 'Crunchyroll';
    if (host.includes('max.com') || host.includes('hbomax.com')) return 'Max';
    if (host.includes('letterboxd.com')) return 'Letterboxd';
    return '';
  } catch {
    return '';
  }
}

export function sanitizeRatings(
  ratings?: Record<string, unknown>,
): Record<string, number> | undefined {
  if (!ratings || typeof ratings !== 'object') return undefined;
  const clean: Record<string, number> = {};
  let count = 0;
  for (const [key, val] of Object.entries(ratings)) {
    if (count >= 4) break;
    const trimmedKey = key.trim();
    if (!trimmedKey || typeof val !== 'number' || !Number.isFinite(val)) continue;
    const clamped = Math.max(1, Math.min(5, Math.round(val)));
    clean[trimmedKey] = clamped;
    count += 1;
  }
  return count > 0 ? clean : undefined;
}

export function getAverageRating(ratings?: Record<string, number>): number | null {
  if (!ratings) return null;
  const values = Object.values(ratings).filter((v) => Number.isFinite(v) && v >= 1 && v <= 5);
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

export function encodeWatchQueuePayload(payload: WatchQueuePayload): string {
  const title = (payload.title || '').trim().slice(0, 100);
  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 240) : '';
  const link = sanitizeSafeUrl(payload.link);
  const platform = typeof payload.platform === 'string' ? payload.platform.trim().slice(0, 32) : '';
  const progress = typeof payload.progress === 'string' ? payload.progress.trim().slice(0, 32) : '';
  const ratings = sanitizeRatings(payload.ratings);

  const clean: WatchQueuePayload = {
    v: 1,
    title,
    ...(note ? { note } : {}),
    ...(link ? { link } : {}),
    ...(platform ? { platform } : {}),
    ...(progress ? { progress } : {}),
    ...(ratings ? { ratings } : {}),
  };
  return JSON.stringify(clean);
}

export function decodeWatchQueuePayload(raw: string): WatchQueuePayload {
  try {
    const parsed = JSON.parse(raw) as Partial<WatchQueuePayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { v: 1, title: 'Saved item' };
    }
    const title =
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 100)
        : 'Saved item';
    const note = typeof parsed.note === 'string' ? parsed.note.trim().slice(0, 240) : '';
    const link = sanitizeSafeUrl(typeof parsed.link === 'string' ? parsed.link : '');
    const platform = typeof parsed.platform === 'string' ? parsed.platform.trim().slice(0, 32) : '';
    const progress = typeof parsed.progress === 'string' ? parsed.progress.trim().slice(0, 32) : '';
    const ratings = sanitizeRatings(parsed.ratings as Record<string, unknown> | undefined);

    return {
      v: 1,
      title,
      ...(note ? { note } : {}),
      ...(link ? { link } : {}),
      ...(platform ? { platform } : {}),
      ...(progress ? { progress } : {}),
      ...(ratings ? { ratings } : {}),
    };
  } catch {
    return { v: 1, title: 'Saved item' };
  }
}

export function filterWatchQueueItems<
  T extends { row: { status: WatchQueueStatus; media_type: WatchMediaType } },
>(
  items: T[],
  tab: WatchQueueFilterTab,
  mediaFilter: 'all' | WatchMediaType = 'all',
): T[] {
  return items.filter((item) => {
    if (mediaFilter !== 'all' && item.row.media_type !== mediaFilter) return false;
    if (tab === 'queue') return item.row.status !== 'done';
    if (tab === 'done') return item.row.status === 'done';
    return true;
  });
}

const STATUS_RANK: Record<WatchQueueStatus, number> = {
  in_progress: 0,
  queued: 1,
  done: 2,
};

export function sortWatchQueueItems<
  T extends { row: { status: WatchQueueStatus; completed_at?: string | null; created_at: string } },
>(items: T[], tab: WatchQueueFilterTab): T[] {
  const copy = [...items];
  if (tab === 'done') {
    return copy.sort((a, b) => {
      const ta = a.row.completed_at || a.row.created_at;
      const tb = b.row.completed_at || b.row.created_at;
      return tb.localeCompare(ta);
    });
  }
  return copy.sort((a, b) => {
    const rankDiff = STATUS_RANK[a.row.status] - STATUS_RANK[b.row.status];
    if (rankDiff !== 0) return rankDiff;
    return b.row.created_at.localeCompare(a.row.created_at);
  });
}

export function pickRandomQueueItem<T>(
  items: T[],
  excludeId?: string,
  getId: (item: T) => string = (item) => String((item as { id?: unknown }).id ?? ''),
  rng: () => number = Math.random,
): T | null {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0];
  const pool = excludeId ? items.filter((item) => getId(item) !== excludeId) : items;
  const activePool = pool.length > 0 ? pool : items;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * activePool.length);
  return activePool[idx] ?? activePool[0];
}
