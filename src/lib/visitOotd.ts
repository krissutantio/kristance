/**
 * Pure Visit Countdown & OOTD Calendar helpers for Kristance Step 4.
 * Zero DOM dependencies so Node tests can run directly against this module.
 */

export interface CountdownParts {
  isPast: boolean;
  isToday: boolean;
  days: number;
  hours: number;
  minutes: number;
  totalDaysLeft: number;
}

export function computeCountdownParts(
  targetIso: string,
  nowMs: number = Date.now(),
): CountdownParts {
  const targetMs = new Date(targetIso).getTime();
  const diffMs = targetMs - nowMs;

  if (diffMs <= 0) {
    const absHours = Math.abs(diffMs) / 3_600_000;
    const isToday = absHours < 24;
    return {
      isPast: !isToday,
      isToday,
      days: 0,
      hours: 0,
      minutes: 0,
      totalDaysLeft: 0,
    };
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const totalDaysLeft = Math.ceil(diffMs / 86_400_000);

  return {
    isPast: false,
    isToday: days === 0 && hours < 12,
    days,
    hours,
    minutes,
    totalDaysLeft,
  };
}

export function formatVisitInTimezone(targetIso: string, timeZone: string): string {
  const dt = new Date(targetIso);
  try {
    return dt.toLocaleString('en-US', {
      timeZone: timeZone || 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return dt.toLocaleString('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

export function buildOotdStoragePath(coupleId: string, postId: string): string {
  return `${coupleId}/ootd/${postId}.enc`;
}

export function shouldExpireOotd(
  post: { is_favorite: boolean; expires_at: string },
  nowMs: number = Date.now(),
): boolean {
  if (post.is_favorite) return false;
  return new Date(post.expires_at).getTime() <= nowMs;
}

export interface CalendarDayCell {
  dateStr: string | null; // YYYY-MM-DD or null for leading/trailing blank cells
  day: number | null;
}

export function buildMonthCalendarGrid(year: number, monthIndex0: number): CalendarDayCell[] {
  const firstDay = new Date(year, monthIndex0, 1);
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const leadingBlanks = firstDay.getDay(); // 0 = Sun ... 6 = Sat

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({ dateStr: null, day: null });
  }

  const mm = String(monthIndex0 + 1).padStart(2, '0');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dd = String(day).padStart(2, '0');
    cells.push({
      dateStr: `${year}-${mm}-${dd}`,
      day,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ dateStr: null, day: null });
  }

  return cells;
}

export function formatMonthTitle(year: number, monthIndex0: number): string {
  const dt = new Date(year, monthIndex0, 1);
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function toDatetimeLocalValue(iso: string): string {
  const dt = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

const CITY_AIRPORT_CODES: Record<string, string> = {
  'los angeles': 'LAX',
  'diamond bar': 'LAX',
  'pasadena': 'LAX',
  'irvine': 'SNA',
  'anaheim': 'SNA',
  'new york': 'NYC',
  'little neck': 'NYC',
  'brooklyn': 'NYC',
  'queens': 'NYC',
  'manhattan': 'NYC',
  'flushing': 'NYC',
  'san francisco': 'SFO',
  'oakland': 'SFO',
  'san jose': 'SJC',
  'chicago': 'ORD',
  'seattle': 'SEA',
  'boston': 'BOS',
  'austin': 'AUS',
  'dallas': 'DFW',
  'houston': 'IAH',
  'miami': 'MIA',
  'atlanta': 'ATL',
  'denver': 'DEN',
  'san diego': 'SAN',
  'phoenix': 'PHX',
  'portland': 'PDX',
  'las vegas': 'LAS',
  'london': 'LON',
  'tokyo': 'TYO',
  'seoul': 'SEL',
  'toronto': 'YYZ',
  'vancouver': 'YVR',
  'sydney': 'SYD',
  'singapore': 'SIN',
  'paris': 'PAR',
  'hong kong': 'HKG',
  'taipei': 'TPE',
  'bangkok': 'BKK',
  'honolulu': 'HNL',
};

export function deriveCityCode(city?: string | null, fallback = 'YOU'): string {
  const raw = city?.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!raw) return fallback;
  if (CITY_AIRPORT_CODES[raw]) return CITY_AIRPORT_CODES[raw];
  const letters = raw.replace(/[^a-z]/g, '').toUpperCase();
  if (letters.length >= 3) return letters.slice(0, 3);
  if (letters.length > 0) return letters;
  return fallback;
}

export function computeVisitProgress({
  startIso,
  targetIso,
  nowMs = Date.now(),
}: {
  startIso?: string | null;
  targetIso: string;
  nowMs?: number;
}): number {
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return 0.5;
  if (nowMs >= targetMs) return 1;

  const parsedStart = startIso ? new Date(startIso).getTime() : Number.NaN;
  const startMs =
    Number.isFinite(parsedStart) && parsedStart < targetMs
      ? parsedStart
      : targetMs - 30 * 86_400_000;

  const ratio = (nowMs - startMs) / Math.max(1, targetMs - startMs);
  return Math.max(0.06, Math.min(0.96, ratio));
}
