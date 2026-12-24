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
 * Sorts a day's clips morning → night for sequential daily vlog playback,
 * breaking same-hour ties by recorded_at ascending.
 */
export function sortClipsChronologically<T extends { hour_slot: number; recorded_at: string }>(
  clips: T[],
): T[] {
  return [...clips].sort((a, b) => {
    if (a.hour_slot !== b.hour_slot) return a.hour_slot - b.hour_slot;
    return new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime();
  });
}
