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

const COUPLE_DAY_ROLLOVER_MINUTES = 3 * 60; // 3:00 AM at the symmetric midpoint offset

export function getTimezoneOffsetMinutes(timeZone: string, date: Date = new Date()): number {
  const safeTz = (timeZone || '').trim() || 'UTC';
  try {
    const parts = getTzParts(date.getTime(), safeTz);
    const localAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    );
    return Math.round((localAsUtc - date.getTime()) / 60_000);
  } catch {
    return 0;
  }
}

function getLocalYmdInTz(utcMs: number, timeZone: string): string {
  try {
    const p = getTzParts(utcMs, timeZone);
    return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
  } catch {
    return new Date(utcMs).toISOString().slice(0, 10);
  }
}

function getShortWeekdayInTz(utcMs: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
    }).format(new Date(utcMs));
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
    }).format(new Date(utcMs));
  }
}

/**
 * Computes a 100% symmetric midpoint UTC offset in minutes between two partner time zones.
 * f(tzA, tzB) === f(tzB, tzA), using the shortest arc across the Pacific dateline when span > 12h.
 */
export function computeCoupleMidpointOffsetMinutes(
  tzA?: string | null,
  tzB?: string | null,
  date: Date = new Date(),
): number {
  const a = (tzA ?? '').trim();
  const b = (tzB ?? '').trim();
  if (!a && !b) return 0;
  if (!a) return getTimezoneOffsetMinutes(b, date);
  if (!b || a === b) return getTimezoneOffsetMinutes(a, date);

  const offA = getTimezoneOffsetMinutes(a, date);
  const offB = getTimezoneOffsetMinutes(b, date);
  const minOff = Math.min(offA, offB);
  const maxOff = Math.max(offA, offB);
  const span = maxOff - minOff;

  if (span <= 720) {
    return Math.round((minOff + maxOff) / 2);
  }

  // Cross-Pacific shortest arc (e.g. Tokyo +540 & LA -480 are 7h apart via dateline, not 17h)
  const raw = Math.round((minOff + maxOff + 1440) / 2);
  return raw > 720 ? raw - 1440 : raw;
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

  const myYmd = getLocalYmdInTz(utcMs, myTz);
  const theirYmd = getLocalYmdInTz(utcMs, partnerTz!);
  const weekdayPrefix = theirYmd !== myYmd ? `${getShortWeekdayInTz(utcMs, partnerTz!)} ` : '';

  return {
    primary: mine.tzShort ? `${mine.hourLabel} ${mine.tzShort}` : mine.hourLabel,
    secondary: `${weekdayPrefix}${theirs.tzShort ? `${theirs.hourLabel} ${theirs.tzShort}` : theirs.hourLabel}`,
  };
}

export function formatTimezoneDelta(
  myTz: string,
  partnerTz?: string | null,
  now: Date = new Date(),
): {
  diffMinutes: number;
  label: string;
  isSameZone: boolean;
  partnerDifferentDay: boolean;
  partnerWeekdayShort: string;
} {
  const safeMyTz = (myTz || '').trim() || 'UTC';
  const safePartnerTz = (partnerTz ?? '').trim();
  if (!safePartnerTz) {
    return {
      diffMinutes: 0,
      label: 'Same time',
      isSameZone: true,
      partnerDifferentDay: false,
      partnerWeekdayShort: getShortWeekdayInTz(now.getTime(), safeMyTz),
    };
  }

  const myOff = getTimezoneOffsetMinutes(safeMyTz, now);
  const partnerOff = getTimezoneOffsetMinutes(safePartnerTz, now);
  const diffMinutes = partnerOff - myOff;
  const myYmd = getLocalYmdInTz(now.getTime(), safeMyTz);
  const partnerYmd = getLocalYmdInTz(now.getTime(), safePartnerTz);
  const partnerDifferentDay = partnerYmd !== myYmd;
  const partnerWeekdayShort = getShortWeekdayInTz(now.getTime(), safePartnerTz);

  if (diffMinutes === 0) {
    return {
      diffMinutes: 0,
      label: 'Same time',
      isSameZone: true,
      partnerDifferentDay,
      partnerWeekdayShort,
    };
  }

  const absHours = Math.abs(diffMinutes) / 60;
  const formattedHours = Number.isInteger(absHours)
    ? String(absHours)
    : absHours.toFixed(1).replace(/\.0$/, '');
  const direction = diffMinutes > 0 ? 'ahead' : 'behind';

  return {
    diffMinutes,
    label: `${formattedHours}h ${direction}`,
    isSameZone: false,
    partnerDifferentDay,
    partnerWeekdayShort,
  };
}

export function formatClipTimestampForViewer(
  recordedAtIso: string,
  myTz: string,
  partnerTz?: string | null,
): {
  spelledDate: string;
  myTime: string;
  partnerTime: string | null;
  isDifferentZone: boolean;
} {
  const dt = new Date(recordedAtIso);
  if (Number.isNaN(dt.getTime())) {
    return { spelledDate: '', myTime: '', partnerTime: null, isDifferentZone: false };
  }
  const safeMyTz = (myTz || '').trim() || 'UTC';
  const safePartnerTz = (partnerTz ?? '').trim();
  const utcMs = dt.getTime();
  const spelledDate = formatSpelledOutDate(recordedAtIso, safeMyTz);

  const delta = safePartnerTz ? formatTimezoneDelta(safeMyTz, safePartnerTz, dt) : null;
  const isDifferentZone = Boolean(delta && !delta.isSameZone);

  const formatTimeWithTz = (tz: string, includeTz: boolean): string => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: 'numeric',
        minute: '2-digit',
        ...(includeTz ? { timeZoneName: 'short' } : {}),
      }).format(dt);
    } catch {
      return dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    }
  };

  const myTime = formatTimeWithTz(safeMyTz, isDifferentZone);
  if (!isDifferentZone || !safePartnerTz) {
    return { spelledDate, myTime, partnerTime: null, isDifferentZone: false };
  }

  const myYmd = getLocalYmdInTz(utcMs, safeMyTz);
  const partnerYmd = getLocalYmdInTz(utcMs, safePartnerTz);
  const weekdayPrefix = partnerYmd !== myYmd ? `${getShortWeekdayInTz(utcMs, safePartnerTz)} ` : '';
  const partnerTime = `${weekdayPrefix}${formatTimeWithTz(safePartnerTz, true)}`;

  return { spelledDate, myTime, partnerTime, isDifferentZone: true };
}

export function inferCityFromTimezone(timeZone: string): string | null {
  const clean = (timeZone || '').trim();
  if (!clean || clean === 'UTC' || clean === 'GMT' || clean.startsWith('Etc/')) return null;
  const segments = clean.split('/');
  if (segments.length < 2) return null;
  const cityRaw = segments[segments.length - 1];
  if (!cityRaw) return null;
  return cityRaw.replace(/_/g, ' ').trim() || null;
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
 * Symmetric couple-shared calendar date (YYYY-MM-DD) rolling over at 3:00 AM at the midpoint
 * offset between both partners' time zones (shortest arc across the Pacific dateline).
 * Both phones compute the exact same date no matter where either partner travels.
 */
export function getCoupleSharedDate(
  tzA?: string | null,
  tzB?: string | null,
  now: Date = new Date(),
): string {
  const midOff = computeCoupleMidpointOffsetMinutes(tzA, tzB, now);
  const shifted = new Date(now.getTime() + (midOff - COUPLE_DAY_ROLLOVER_MINUTES) * 60_000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the exact UTC [startIso, endIso) bounds for a couple-shared date (YYYY-MM-DD).
 */
export function getCoupleSharedDayUtcBounds(
  sharedDate: string,
  tzA?: string | null,
  tzB?: string | null,
  refDate: Date = new Date(),
): { startIso: string; endIso: string } {
  const [y, m, d] = sharedDate.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return getCoupleSharedDayUtcBounds(getCoupleSharedDate(tzA, tzB, refDate), tzA, tzB, refDate);
  }
  const midOff = computeCoupleMidpointOffsetMinutes(tzA, tzB, refDate);
  const startMs = Date.UTC(y, m - 1, d) - (midOff - COUPLE_DAY_ROLLOVER_MINUTES) * 60_000;
  const endMs = startMs + 24 * 60 * 60 * 1000;
  return {
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs).toISOString(),
  };
}

/**
 * Backwards-compatible canonical UTC couple calendar date (UTC YYYY-MM-DD).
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
