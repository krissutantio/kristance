/**
 * Pure Partner Pulse & Gentle Check-Ins helpers for Kristance V2 Step 1.
 * Zero DOM dependencies so Node unit tests can run directly against this module.
 */

import { getLocalClockInTimezone, isHourInWakingWindow } from './promptSchedule.ts';

export type CheckinKind =
  | 'thinking'
  | 'miss_you'
  | 'rough_day'
  | 'proud'
  | 'sweet_dreams'
  | 'hug_back';

export interface CheckinPreset {
  kind: CheckinKind;
  label: string;
  receivedPhrase: string;
  replyLabel: string;
  quickReplyOnly?: boolean;
}

export const CHECKIN_PRESETS: CheckinPreset[] = [
  {
    kind: 'thinking',
    label: 'Thinking of you',
    receivedPhrase: 'is thinking of you',
    replyLabel: 'Thinking of you too',
  },
  {
    kind: 'miss_you',
    label: 'I miss you',
    receivedPhrase: 'misses you',
    replyLabel: 'Miss you too',
  },
  {
    kind: 'rough_day',
    label: 'Rough day — send hugs',
    receivedPhrase: 'is having a rough day — send hugs',
    replyLabel: 'Sending big hugs',
  },
  {
    kind: 'proud',
    label: 'Proud of you',
    receivedPhrase: 'is proud of you',
    replyLabel: 'Thank you',
  },
  {
    kind: 'sweet_dreams',
    label: 'Sweet dreams',
    receivedPhrase: 'wishes you sweet dreams',
    replyLabel: 'Sweet dreams',
  },
  {
    kind: 'hug_back',
    label: 'Sending big hugs',
    receivedPhrase: 'sent hugs back',
    replyLabel: 'Sending big hugs',
    quickReplyOnly: true,
  },
];

export const PRIMARY_CHECKIN_PRESETS = CHECKIN_PRESETS.filter((p) => !p.quickReplyOnly);

export function getCheckinPreset(kind: string): CheckinPreset {
  return CHECKIN_PRESETS.find((p) => p.kind === kind) ?? CHECKIN_PRESETS[0];
}

export const STATUS_PRESETS = [
  'Working',
  'Studying',
  'Grabbing coffee',
  'Eating',
  'Out & about',
  'Cozy at home',
  'Missing you',
  'Winding down',
] as const;

export const STATUS_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 hours
export const CHECKIN_FRESH_MS = 14 * 60 * 60 * 1000; // 14 hours (survives 12h sleep gaps)
export const CHECKIN_PUSH_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
export const WEATHER_CACHE_FRESH_MS = 30 * 60 * 1000; // 30 minutes
export const WEATHER_CACHE_STALE_MS = 3 * 60 * 60 * 1000; // 3 hours offline fallback

export type WeatherIconKey =
  | 'sun'
  | 'moon'
  | 'cloud_sun'
  | 'cloud_moon'
  | 'cloud'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export function formatTemperature(tempC: number, unit: 'F' | 'C' = 'F'): string {
  if (!Number.isFinite(tempC)) return '--';
  if (unit === 'C') {
    return `${Math.round(tempC)}°C`;
  }
  return `${Math.round((tempC * 9) / 5 + 32)}°F`;
}

export function describeWeatherCode(
  wmoCode: number,
  isDay: boolean,
): { label: string; iconKey: WeatherIconKey } {
  if (wmoCode === 0) {
    return isDay
      ? { label: 'Clear', iconKey: 'sun' }
      : { label: 'Clear night', iconKey: 'moon' };
  }
  if (wmoCode === 1 || wmoCode === 2) {
    return isDay
      ? { label: 'Partly cloudy', iconKey: 'cloud_sun' }
      : { label: 'Partly cloudy', iconKey: 'cloud_moon' };
  }
  if (wmoCode === 3) {
    return { label: 'Overcast', iconKey: 'cloud' };
  }
  if (wmoCode === 45 || wmoCode === 48) {
    return { label: 'Foggy', iconKey: 'fog' };
  }
  if (wmoCode >= 51 && wmoCode <= 57) {
    return { label: 'Drizzle', iconKey: 'drizzle' };
  }
  if ((wmoCode >= 61 && wmoCode <= 67) || (wmoCode >= 80 && wmoCode <= 82)) {
    return { label: 'Rain', iconKey: 'rain' };
  }
  if ((wmoCode >= 71 && wmoCode <= 77) || wmoCode === 85 || wmoCode === 86) {
    return { label: 'Snow', iconKey: 'snow' };
  }
  if (wmoCode >= 95) {
    return { label: 'Storm', iconKey: 'storm' };
  }
  return isDay
    ? { label: 'Partly cloudy', iconKey: 'cloud_sun' }
    : { label: 'Cloudy night', iconKey: 'cloud_moon' };
}

export function isStatusFresh(statusUpdatedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!statusUpdatedAt) return false;
  const ms = new Date(statusUpdatedAt).getTime();
  if (Number.isNaN(ms)) return false;
  return nowMs - ms <= STATUS_MAX_AGE_MS && ms <= nowMs + 5 * 60 * 1000;
}

export function isCheckinFresh(createdAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!createdAt) return false;
  const ms = new Date(createdAt).getTime();
  if (Number.isNaN(ms)) return false;
  return nowMs - ms <= CHECKIN_FRESH_MS && ms <= nowMs + 5 * 60 * 1000;
}

export function isCheckinPushCoolingDown(
  lastPushAt: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!lastPushAt) return false;
  const ms = new Date(lastPushAt).getTime();
  if (Number.isNaN(ms)) return false;
  return nowMs - ms < CHECKIN_PUSH_COOLDOWN_MS && ms <= nowMs + 5 * 60 * 1000;
}

export function formatPartnerLocalTime(
  timeZone: string,
  wakeHour = 8,
  sleepHour = 22,
  now: Date = new Date(),
): { timeText: string; localHour: number; isQuietHours: boolean } {
  const safeTz = timeZone || 'UTC';
  let timeText = '';
  try {
    timeText = new Intl.DateTimeFormat([], {
      timeZone: safeTz,
      hour: 'numeric',
      minute: '2-digit',
    }).format(now);
  } catch {
    timeText = new Intl.DateTimeFormat([], {
      timeZone: 'UTC',
      hour: 'numeric',
      minute: '2-digit',
    }).format(now);
  }

  const { localHour } = getLocalClockInTimezone(now, safeTz);
  const isQuietHours = !isHourInWakingWindow(localHour, wakeHour, sleepHour);
  return { timeText, localHour, isQuietHours };
}

export type PartnerSkyMood = 'sunrise' | 'day' | 'golden' | 'rain' | 'snow' | 'night';

export function getPartnerSkyMood(params: {
  localHour: number;
  isQuietHours: boolean;
  weatherCode?: number | null;
  isDay?: boolean | null;
}): PartnerSkyMood {
  const code = params.weatherCode;
  if (typeof code === 'number') {
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (
      (code >= 51 && code <= 57) ||
      (code >= 61 && code <= 67) ||
      (code >= 80 && code <= 82) ||
      code >= 95
    ) {
      return 'rain';
    }
  }
  if (params.isQuietHours || params.isDay === false || params.localHour >= 21 || params.localHour < 5) {
    return 'night';
  }
  if (params.localHour >= 5 && params.localHour <= 7) return 'sunrise';
  if (params.localHour >= 17 && params.localHour <= 20) return 'golden';
  return 'day';
}

export interface DecodedCheckinPayload {
  kind: CheckinKind;
  note?: string;
}

export function encodeCheckinPayload(kind: CheckinKind, note?: string): string {
  const trimmed = note?.trim();
  const payload: DecodedCheckinPayload = trimmed ? { kind, note: trimmed.slice(0, 80) } : { kind };
  return JSON.stringify(payload);
}

export function decodeCheckinPayload(raw: string): DecodedCheckinPayload {
  try {
    const parsed = JSON.parse(raw) as { kind?: unknown; note?: unknown };
    const valid = CHECKIN_PRESETS.some((p) => p.kind === parsed.kind);
    const kind: CheckinKind = valid ? (parsed.kind as CheckinKind) : 'thinking';
    const note = typeof parsed.note === 'string' && parsed.note.trim() ? parsed.note.trim() : undefined;
    return note ? { kind, note } : { kind };
  } catch {
    return { kind: 'thinking' };
  }
}
