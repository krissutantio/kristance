/**
 * Pure waking-hours, low-key prompt schedule, and timezone helpers for Kristance Step 3.
 * Zero DOM dependencies so Node unit tests can run directly against this module.
 */

export const COMMON_TIMEZONES: Array<{ value: string; label: string }> = [
  { value: 'America/Los_Angeles', label: 'Pacific (Los Angeles / Vancouver)' },
  { value: 'America/Denver', label: 'Mountain (Denver / Phoenix)' },
  { value: 'America/Chicago', label: 'Central (Chicago / Dallas)' },
  { value: 'America/New_York', label: 'Eastern (New York / Toronto)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii (Honolulu)' },
  { value: 'America/Anchorage', label: 'Alaska (Anchorage)' },
  { value: 'Europe/London', label: 'UK (London)' },
  { value: 'Europe/Paris', label: 'Central Europe (Paris / Berlin)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'Asia/Jakarta', label: 'Indonesia West (Jakarta / WIB)' },
  { value: 'Asia/Tokyo', label: 'Japan (Tokyo)' },
  { value: 'Asia/Seoul', label: 'Korea (Seoul)' },
  { value: 'Asia/Hong_Kong', label: 'Hong Kong / Taipei' },
  { value: 'Asia/Manila', label: 'Manila' },
  { value: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)' },
  { value: 'UTC', label: 'UTC' },
];

export function getLocalClockInTimezone(
  date: Date,
  timeZone: string,
): { localDate: string; localHour: number } {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    });
  }

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const parsedHour = Number.parseInt(map.hour ?? '0', 10);
  return {
    localDate: `${map.year}-${map.month}-${map.day}`,
    localHour: Number.isNaN(parsedHour) ? 0 : parsedHour % 24,
  };
}

export function getActiveWakingHours(wakeHour: number, sleepHour: number): number[] {
  const start = Math.max(0, Math.min(23, Math.floor(wakeHour)));
  const end = Math.max(0, Math.min(23, Math.floor(sleepHour)));
  const hours: number[] = [];

  if (start <= end) {
    for (let h = start; h <= end; h += 1) hours.push(h);
  } else {
    // Handles overnight schedules like 10 AM → 1 AM
    for (let h = start; h <= 23; h += 1) hours.push(h);
    for (let h = 0; h <= end; h += 1) hours.push(h);
  }
  return hours;
}

export function isHourInWakingWindow(hour: number, wakeHour: number, sleepHour: number): boolean {
  return getActiveWakingHours(wakeHour, sleepHour).includes(((hour % 24) + 24) % 24);
}

/**
 * Picks up to 4 evenly spaced local hours inside the waking window for low-key mode.
 */
export function getLowKeyHours(wakeHour: number, sleepHour: number): number[] {
  const active = getActiveWakingHours(wakeHour, sleepHour);
  if (active.length <= 4) return active;

  const picked = new Set<number>();
  for (let i = 0; i < 4; i += 1) {
    const idx = Math.round((i * (active.length - 1)) / 3);
    picked.add(active[idx]);
  }
  return active.filter((h) => picked.has(h));
}

export interface ShouldPromptParams {
  promptsPaused: boolean;
  promptsPausedUntil: string | null;
  wakeHour: number;
  sleepHour: number;
  promptMode: 'hourly' | 'low_key';
  lastPromptedSlot: string | null;
  localDate: string;
  localHour: number;
  alreadyPostedThisHour: boolean;
  nowMs?: number;
}

export function shouldPromptAtHour({
  promptsPaused,
  promptsPausedUntil,
  wakeHour,
  sleepHour,
  promptMode,
  lastPromptedSlot,
  localDate,
  localHour,
  alreadyPostedThisHour,
  nowMs = Date.now(),
}: ShouldPromptParams): boolean {
  if (promptsPaused) return false;

  if (promptsPausedUntil) {
    const untilMs = new Date(promptsPausedUntil).getTime();
    if (!Number.isNaN(untilMs) && untilMs > nowMs) return false;
  }

  const slotKey = `${localDate}-${localHour}`;
  if (lastPromptedSlot === slotKey) return false;
  if (alreadyPostedThisHour) return false;

  if (!isHourInWakingWindow(localHour, wakeHour, sleepHour)) return false;

  if (promptMode === 'low_key') {
    return getLowKeyHours(wakeHour, sleepHour).includes(localHour);
  }

  return true;
}

export function isCurrentlyPaused(
  profile: { prompts_paused: boolean; prompts_paused_until: string | null },
  nowMs: number = Date.now(),
): boolean {
  if (profile.prompts_paused) return true;
  if (profile.prompts_paused_until) {
    const untilMs = new Date(profile.prompts_paused_until).getTime();
    if (!Number.isNaN(untilMs) && untilMs > nowMs) return true;
  }
  return false;
}

export function computeTomorrowWakeIso(
  wakeHour: number,
  now: Date = new Date(),
  timeZone?: string,
): string {
  const safeWake = Math.max(0, Math.min(23, Math.floor(wakeHour)));
  if (timeZone) {
    const { localDate, localHour } = getLocalClockInTimezone(now, timeZone);
    const [y, m, d] = localDate.split('-').map((n) => Number.parseInt(n, 10));
    const targetDayOffset = localHour < safeWake ? 0 : 1;
    // Probe UTC timestamp matching target local YYYY-MM-DD HH:00 in timeZone
    const baseUtcMs = Date.UTC(y, (m || 1) - 1, (d || 1) + targetDayOffset, safeWake, 0, 0, 0);
    const probe = getLocalClockInTimezone(new Date(baseUtcMs), timeZone);
    const [py, pm, pd] = probe.localDate.split('-').map((n) => Number.parseInt(n, 10));
    const probeDays = Math.round(Date.UTC(py, (pm || 1) - 1, pd || 1) / 86_400_000);
    const targetDays = Math.round(Date.UTC(y, (m || 1) - 1, (d || 1) + targetDayOffset) / 86_400_000);
    const deltaHours = (targetDays - probeDays) * 24 + (safeWake - probe.localHour);
    return new Date(baseUtcMs + deltaHours * 3_600_000).toISOString();
  }

  const next = new Date(now);
  if (next.getHours() >= safeWake) {
    next.setDate(next.getDate() + 1);
  }
  next.setHours(safeWake, 0, 0, 0);
  return next.toISOString();
}

export type PartnerNotifyEvent =
  | 'new_clip'
  | 'new_ootd'
  | 'clip_reaction'
  | 'ootd_reaction'
  | 'check_in'
  | 'daily_question'
  | 'doodle'
  | 'watch_queue'
  | 'watch_pick'
  | 'memory_map'
  | 'pet_care'
  | 'visit_update'
  | 'quick_nudge'
  | 'capsule';

export type PartnerNotifyDetail =
  | 'miss_you'
  | 'thinking'
  | 'rough_day'
  | 'proud'
  | 'sweet_dreams'
  | 'hug_back';

export function shouldNotifyPartnerActivity(params: {
  promptsPaused: boolean;
  promptsPausedUntil: string | null;
  timezone: string;
  wakeHour: number;
  sleepHour: number;
  nowDate?: Date;
}): { allowed: boolean; reason?: 'quiet_hours' } {
  // Partner-initiated warmth bypasses hourly clip reminder pause; only quiet hours suppress lock-screen pings.
  const nowDate = params.nowDate ?? new Date();
  const { localHour } = getLocalClockInTimezone(nowDate, params.timezone);
  if (!isHourInWakingWindow(localHour, params.wakeHour, params.sleepHour)) {
    return { allowed: false, reason: 'quiet_hours' };
  }

  return { allowed: true };
}

/**
 * Builds a warm, expressive, privacy-safe push payload using only whitelisted event + preset enums.
 * Never includes private notes, captions, doodles, photos, or custom user text.
 */
export function buildPartnerActivityPayload(
  senderName: string,
  event: PartnerNotifyEvent,
  detail?: PartnerNotifyDetail | string,
): { title: string; body: string; tag: string } {
  const cleanName = senderName.trim() || 'Your partner';
  switch (event) {
    case 'new_clip':
      return {
        title: 'Kristance',
        body: `${cleanName} shared a new clip`,
        tag: 'kristance-partner-clip',
      };
    case 'new_ootd':
      return {
        title: 'Kristance',
        body: `${cleanName} posted today's fit`,
        tag: 'kristance-partner-ootd',
      };
    case 'clip_reaction':
      return {
        title: 'Kristance',
        body: `${cleanName} reacted to your clip`,
        tag: 'kristance-partner-clip-react',
      };
    case 'ootd_reaction':
      return {
        title: 'Kristance',
        body: `${cleanName} loved your fit`,
        tag: 'kristance-partner-ootd-react',
      };
    case 'check_in': {
      const bodyByDetail: Record<string, string> = {
        miss_you: `${cleanName} is missing you ♥`,
        thinking: `${cleanName} is thinking of you ✨`,
        rough_day: `${cleanName} is having a rough day — send hugs`,
        proud: `${cleanName} is proud of you`,
        sweet_dreams: `${cleanName} wished you sweet dreams 🌙`,
        hug_back: `${cleanName} sent hugs back ♥`,
      };
      return {
        title: 'Kristance',
        body: (detail && bodyByDetail[detail]) || `${cleanName} sent you a gentle check-in ♥`,
        tag: 'kristance-partner-checkin',
      };
    }
    case 'daily_question':
      return {
        title: 'Kristance',
        body: `${cleanName} answered today's question — open to unseal`,
        tag: 'kristance-partner-question',
      };
    case 'doodle':
      return {
        title: 'Kristance',
        body: `${cleanName} drew you a doodle`,
        tag: 'kristance-partner-doodle',
      };
    case 'watch_queue':
      return {
        title: 'Kristance',
        body: `${cleanName} added to your watch & listen list`,
        tag: 'kristance-partner-queue',
      };
    case 'watch_pick':
      return {
        title: 'Kristance',
        body: `${cleanName} spun tonight's watch pick`,
        tag: 'kristance-partner-watch-pick',
      };
    case 'memory_map':
      return {
        title: 'Kristance',
        body: `${cleanName} pinned a spot on your memory map`,
        tag: 'kristance-partner-map',
      };
    case 'pet_care':
      return {
        title: 'Kristance',
        body: `${cleanName} checked in on the plushies`,
        tag: 'kristance-partner-pets',
      };
    case 'visit_update':
      return {
        title: 'Kristance',
        body: `${cleanName} updated your next visit`,
        tag: 'kristance-partner-visit',
      };
    case 'quick_nudge':
      return {
        title: 'Kristance',
        body: `${cleanName} poked you in Kristance ♥`,
        tag: 'kristance-partner-nudge',
      };
    case 'capsule':
      return {
        title: 'Kristance',
        body: `${cleanName} sealed an Open-When capsule for you 💌`,
        tag: 'kristance-partner-capsule',
      };
  }
}
