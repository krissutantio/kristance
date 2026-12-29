/**
 * Pure date/hour timeline & storage path helpers for Kristance Step 2.
 * Zero DOM dependencies so Node tests can run directly against this module.
 */

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function shiftLocalDate(dateStr: string, deltaDays: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateString(dt);
}

export function formatDateHeader(dateStr: string, todayStr: string): string {
  const dt = parseLocalDate(dateStr);
  const shortLabel = dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  if (dateStr === todayStr) return `Today · ${shortLabel}`;
  if (dateStr === shiftLocalDate(todayStr, -1)) return `Yesterday · ${shortLabel}`;
  return shortLabel;
}

export function formatSpelledOutDate(iso: string, timeZone?: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  if (timeZone) {
    try {
      return dt.toLocaleDateString('en-US', {
        timeZone,
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      // Fallback to device locale timezone if invalid
    }
  }
  return dt.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatHourSlot(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

export interface BuildDayHoursParams {
  selectedDate: string;
  todayDate: string;
  currentHour: number;
  postedHours: number[];
  defaultStart?: number;
  defaultEnd?: number;
}

/**
 * Returns hour slots (0-23) in newest-first order so the current/latest moment
 * appears right at the top of the phone screen.
 */
export function buildDayHours({
  selectedDate,
  todayDate,
  currentHour,
  postedHours,
  defaultStart = 8,
  defaultEnd = 22,
}: BuildDayHoursParams): number[] {
  const validPosted = postedHours.filter((h) => h >= 0 && h <= 23);

  let minHour = defaultStart;
  let maxHour = defaultEnd;

  if (selectedDate === todayDate) {
    // Always include currentHour so the user can always post for right now
    minHour = Math.min(defaultStart, currentHour, ...validPosted);
    maxHour = Math.max(Math.min(currentHour, defaultEnd), currentHour, ...validPosted);
  } else {
    minHour = validPosted.length > 0 ? Math.min(defaultStart, ...validPosted) : defaultStart;
    maxHour = validPosted.length > 0 ? Math.max(defaultEnd, ...validPosted) : defaultEnd;
  }

  minHour = Math.max(0, minHour);
  maxHour = Math.min(23, maxHour);

  const hours: number[] = [];
  for (let h = maxHour; h >= minHour; h -= 1) {
    hours.push(h);
  }
  return hours;
}

export function buildClipStoragePath(coupleId: string, clipId: string): string {
  return `${coupleId}/clips/${clipId}.enc`;
}

export function buildVoiceStoragePath(coupleId: string, reactionId: string): string {
  return `${coupleId}/voices/${reactionId}.enc`;
}

export function daysUntilExpiry(expiresAtIso: string, nowMs: number = Date.now()): number {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  return Math.max(0, Math.ceil(diffMs / 86_400_000));
}

/**
 * Sorts a day's clips in true chronological order (earliest → latest)
 * across time zones for sequential daily vlog playback.
 */
export function sortClipsChronologically<T extends { hour_slot: number; recorded_at: string }>(
  clips: T[],
): T[] {
  return [...clips].sort((a, b) => {
    return new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime();
  });
}

/**
 * Returns the UTC hour index for a timestamp so both partners in different
 * time zones match up at the exact same real-world hour (e.g. 7 AM PST === 10 AM EST).
 */
export function getUtcHourBucket(isoTimestamp: string): number {
  return Math.floor(new Date(isoTimestamp).getTime() / 3_600_000);
}

function getTzParts(
  utcMs: number,
  timeZone: string,
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const map: Record<string, number> = {};
  for (const part of formatter.formatToParts(new Date(utcMs))) {
    if (part.type !== 'literal') {
      map[part.type] = Number.parseInt(part.value, 10);
    }
  }
  return {
    year: map.year ?? 1970,
    month: map.month ?? 1,
    day: map.day ?? 1,
    hour: (map.hour ?? 0) % 24,
    minute: map.minute ?? 0,
    second: map.second ?? 0,
  };
}

function localMidnightToUtcMs(localDate: string, timeZone: string): number {
  const [y, m, d] = localDate.split('-').map((n) => Number.parseInt(n, 10));
  const year = y || 1970;
  const month = m || 1;
  const day = d || 1;
  const targetAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0);

  try {
    // 2-pass offset refinement handles DST transitions cleanly
    let guess = targetAsUtc;
    for (let i = 0; i < 2; i += 1) {
      const parts = getTzParts(guess, timeZone);
      const localAsUtc = Date.UTC(
        parts.year,
        parts.month - 1,
        parts.day,
        parts.hour,
        parts.minute,
        parts.second,
        0,
      );
      guess = targetAsUtc - (localAsUtc - guess);
    }
    return guess;
  } catch {
    return new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
  }
}

export interface DayUtcBounds {
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
}

/**
 * Returns the exact UTC [start, end) range covering a full local calendar day
 * in the viewer's timezone so partner clips recorded on that same real-world day
 * are fetched even if they cross midnight in the partner's timezone.
 */
export function getDayUtcBounds(localDate: string, timeZone: string): DayUtcBounds {
  const startMs = localMidnightToUtcMs(localDate, timeZone);
  const endMs = localMidnightToUtcMs(shiftLocalDate(localDate, 1), timeZone);
  return {
    startMs,
    endMs,
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs).toISOString(),
  };
}

export function formatHourInTimezone(
  utcMs: number,
  timeZone: string,
): { hourLabel: string; tzShort: string; localHour: number } {
  try {
    const parts = getTzParts(utcMs, timeZone);
    const localHour = parts.hour;
    const tzPart = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    })
      .formatToParts(new Date(utcMs))
      .find((p) => p.type === 'timeZoneName');
    return {
      hourLabel: formatHourSlot(localHour),
      tzShort: tzPart?.value ?? '',
      localHour,
    };
  } catch {
    const dt = new Date(utcMs);
    const localHour = dt.getHours();
    return {
      hourLabel: formatHourSlot(localHour),
      tzShort: '',
      localHour,
    };
  }
}

export function formatSyncedHourBadge(
  utcHourBucket: number,
  myTz: string,
  partnerTz?: string | null,
): { primary: string; secondary: string | null } {
  const utcMs = utcHourBucket * 3_600_000;
  const mine = formatHourInTimezone(utcMs, myTz);
  const theirs = partnerTz ? formatHourInTimezone(utcMs, partnerTz) : null;

  if (!theirs || (mine.hourLabel === theirs.hourLabel && mine.tzShort === theirs.tzShort)) {
    return { primary: mine.hourLabel, secondary: null };
  }

  return {
    primary: mine.tzShort ? `${mine.hourLabel} ${mine.tzShort}` : mine.hourLabel,
    secondary: theirs.tzShort ? `${theirs.hourLabel} ${theirs.tzShort}` : theirs.hourLabel,
  };
}

export interface SyncedMomentSlot<T> {
  utcHourBucket: number;
  mine?: T;
  partner?: T;
}

export function buildSyncedMomentSlots<T extends { user_id: string; recorded_at: string }>({
  clips,
  myUserId,
  includeCurrentBucket,
}: {
  clips: T[];
  myUserId: string;
  includeCurrentBucket?: number;
}): SyncedMomentSlot<T>[] {
  const map = new Map<number, SyncedMomentSlot<T>>();

  for (const clip of clips) {
    const bucket = getUtcHourBucket(clip.recorded_at);
    const entry = map.get(bucket) ?? { utcHourBucket: bucket };
    const isMine = clip.user_id === myUserId;
    const prev = isMine ? entry.mine : entry.partner;
    if (!prev || new Date(clip.recorded_at).getTime() >= new Date(prev.recorded_at).getTime()) {
      if (isMine) entry.mine = clip;
      else entry.partner = clip;
    }
    map.set(bucket, entry);
  }

  if (typeof includeCurrentBucket === 'number' && !map.has(includeCurrentBucket)) {
    map.set(includeCurrentBucket, { utcHourBucket: includeCurrentBucket });
  }

  return [...map.values()].sort((a, b) => a.utcHourBucket - b.utcHourBucket);
}

/**
 * Canonical shared couple calendar date (UTC YYYY-MM-DD), matching weeklyStats.getUtcWeekKey.
 * Ensures partners 12+ hours apart (e.g. Vietnam <-> NYC) share the exact same Daily Question,
 * daily streak bucket, both-posted bonus window, and Daily Treat Basket.
 */
export function getSharedCoupleDate(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the UTC [startIso, endIso) bounds for a shared couple date (YYYY-MM-DD).
 */
export function getSharedDayUtcBounds(sharedDate: string): { startIso: string; endIso: string } {
  const start = new Date(`${sharedDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime())) {
    const fallback = getSharedCoupleDate();
    return getSharedDayUtcBounds(fallback);
  }
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}
