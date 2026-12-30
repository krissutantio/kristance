/**
 * Pure projection, distance, region, sorting, grouping, date, and E2EE payload
 * helpers for the Kristance Private Memory Map. Zero DOM dependencies for Node tests.
 */

export type MemoryPinKind = 'visited' | 'dream';
export type MemorySortMode = 'timeline' | 'recent' | 'az';

export const MEMORY_PIN_REACTIONS = ['❤️', '🥹', '✈️', '✨'] as const;

export interface MemoryPinPayload {
  v: 1;
  placeName: string;
  lat: number;
  lon: number;
  city?: string;
  country?: string;
  dateIso?: string;
  date?: string;
  note?: string;
  photoPath?: string;
  photoIv?: string;
  photoMime?: string;
  reactions?: Record<string, string>;
}

function sanitizePinReactions(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 4) break;
    const cleanKey = key.trim().slice(0, 64);
    const cleanVal = typeof val === 'string' ? val.trim().slice(0, 8) : '';
    if (cleanKey && cleanVal) {
      out[cleanKey] = cleanVal;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

export const MAP_VIEW_WIDTH = 1000;
export const MAP_VIEW_HEIGHT = 500;
export const MAP_LAT_MAX = 82;
export const MAP_LAT_MIN = -62;

export interface MapRegion {
  id: 'world' | 'us' | 'europe' | 'asia';
  label: string;
  cx: number;
  cy: number;
  zoom: number;
}

export const MAP_REGIONS: MapRegion[] = [
  { id: 'world', label: 'World', cx: 500, cy: 250, zoom: 1 },
  { id: 'us', label: 'US', cx: 225, cy: 155, zoom: 2.9 },
  { id: 'europe', label: 'Europe', cx: 530, cy: 112, zoom: 3.4 },
  { id: 'asia', label: 'Asia', cx: 795, cy: 175, zoom: 2.6 },
];

const COUNTRY_CODE_FALLBACK: Record<string, string> = {
  US: 'United States',
  JP: 'Japan',
  CA: 'Canada',
  GB: 'United Kingdom',
  FR: 'France',
  IT: 'Italy',
  KR: 'South Korea',
  AU: 'Australia',
  DE: 'Germany',
  ES: 'Spain',
  MX: 'Mexico',
  TW: 'Taiwan',
  TH: 'Thailand',
  SG: 'Singapore',
  ID: 'Indonesia',
  NZ: 'New Zealand',
  CH: 'Switzerland',
  PT: 'Portugal',
  GR: 'Greece',
  NL: 'Netherlands',
  PH: 'Philippines',
  VN: 'Vietnam',
  MY: 'Malaysia',
};

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_LOOKUP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

const SEASON_TO_MONTH: Record<string, string> = {
  spring: '03',
  summer: '06',
  fall: '09',
  autumn: '09',
  winter: '12',
};

export function buildMemoryPhotoStoragePath(coupleId: string, photoId: string): string {
  return `${coupleId}/memory/${photoId}.enc`;
}

export function countryCodeToName(code: string): string {
  const trimmed = (code || '').trim();
  if (!trimmed) return '';
  if (!/^[A-Z]{2}$/i.test(trimmed)) return trimmed;
  const upper = trimmed.toUpperCase();
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(['en'], { type: 'region' }).of(upper);
      if (display && display !== upper) return display;
    }
  } catch {
    // Fall back to static map below
  }
  return COUNTRY_CODE_FALLBACK[upper] ?? upper;
}

export function inferCountryAndCity(
  payload: Pick<MemoryPinPayload, 'placeName' | 'country' | 'city'>,
): { country: string; city: string } {
  const explicitCountry = typeof payload.country === 'string'
    ? countryCodeToName(payload.country)
    : '';
  const explicitCity = typeof payload.city === 'string' ? payload.city.trim() : '';

  const parts = (payload.placeName || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (explicitCountry || explicitCity) {
    const inferredCity = explicitCity || parts[0] || 'Saved spot';
    const inferredCountry =
      explicitCountry || (parts.length >= 2 ? countryCodeToName(parts[parts.length - 1]) : '');
    return { country: inferredCountry, city: inferredCity };
  }

  if (parts.length >= 2) {
    return {
      city: parts[0],
      country: countryCodeToName(parts[parts.length - 1]),
    };
  }

  return {
    city: parts[0] || 'Saved spot',
    country: '',
  };
}

function maxDayInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function buildDateIso(year: string, month: string, day: string): string | undefined {
  const yTrim = (year || '').trim();
  if (!/^\d{4}$/.test(yTrim)) return undefined;
  const yNum = Number(yTrim);
  if (yNum < 1900 || yNum > 2100) return undefined;

  const mTrim = (month || '').trim();
  if (!mTrim) return yTrim;
  const mNum = Number(mTrim);
  if (!Number.isInteger(mNum) || mNum < 1 || mNum > 12) return yTrim;
  const mStr = String(mNum).padStart(2, '0');

  const dTrim = (day || '').trim();
  if (!dTrim) return `${yTrim}-${mStr}`;
  const dNum = Number(dTrim);
  if (!Number.isInteger(dNum) || dNum < 1) return `${yTrim}-${mStr}`;
  const clampedDay = Math.min(dNum, maxDayInMonth(yNum, mNum));
  return `${yTrim}-${mStr}-${String(clampedDay).padStart(2, '0')}`;
}

export function parseDateIsoParts(
  dateIso?: string,
  legacyDate?: string,
): { year: string; month: string; day: string } {
  const iso = (dateIso || '').trim();
  const isoMatch = iso.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (isoMatch) {
    return {
      year: isoMatch[1],
      month: isoMatch[2] ?? '',
      day: isoMatch[3] ?? '',
    };
  }

  const legacy = (legacyDate || '').trim();
  if (!legacy) return { year: '', month: '', day: '' };

  const legacyIso = legacy.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (legacyIso) {
    return {
      year: legacyIso[1],
      month: legacyIso[2] ?? '',
      day: legacyIso[3] ?? '',
    };
  }

  const fullMatch = legacy.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (fullMatch) {
    const m = MONTH_LOOKUP[fullMatch[1].toLowerCase()];
    if (m) {
      return {
        year: fullMatch[3],
        month: m,
        day: String(Number(fullMatch[2])).padStart(2, '0'),
      };
    }
  }

  const monthYearMatch = legacy.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (monthYearMatch) {
    const key = monthYearMatch[1].toLowerCase();
    const m = MONTH_LOOKUP[key] ?? SEASON_TO_MONTH[key];
    if (m) {
      return {
        year: monthYearMatch[2],
        month: m,
        day: '',
      };
    }
  }

  const yearOnlyMatch = legacy.match(/\b(19\d{2}|20\d{2}|2100)\b/);
  if (yearOnlyMatch) {
    return { year: yearOnlyMatch[1], month: '', day: '' };
  }

  return { year: '', month: '', day: '' };
}

export function getTimelineSortKey(
  payload: Pick<MemoryPinPayload, 'dateIso' | 'date'>,
): number | null {
  const parts = parseDateIsoParts(payload.dateIso, payload.date);
  if (!parts.year) return null;
  const y = Number(parts.year);
  const m = parts.month ? Number(parts.month) : 0;
  const d = parts.day ? Number(parts.day) : 0;
  if (!Number.isFinite(y)) return null;
  return y * 10000 + m * 100 + d;
}

export function formatPinDate(
  payload: Pick<MemoryPinPayload, 'dateIso' | 'date'>,
): string {
  const iso = (payload.dateIso || '').trim();
  const match = iso.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  if (match) {
    const year = match[1];
    const monthIdx = match[2] ? Number(match[2]) - 1 : -1;
    const day = match[3] ? Number(match[3]) : null;
    if (monthIdx >= 0 && monthIdx < 12) {
      const mLabel = MONTH_NAMES_SHORT[monthIdx];
      return day ? `${mLabel} ${day}, ${year}` : `${mLabel} ${year}`;
    }
    return year;
  }
  return (payload.date || '').trim();
}

export function sortMemoryPins<
  T extends { row: { kind: MemoryPinKind; created_at: string }; payload: MemoryPinPayload },
>(
  items: T[],
  sortMode: MemorySortMode,
  filterKind: 'all' | MemoryPinKind = 'all',
): T[] {
  const copy = [...items];

  const byCreatedDesc = (a: T, b: T) =>
    b.row.created_at.localeCompare(a.row.created_at);

  if (sortMode === 'recent') {
    return copy.sort(byCreatedDesc);
  }

  if (sortMode === 'timeline') {
    const ascending = filterKind === 'dream';
    return copy.sort((a, b) => {
      const ka = getTimelineSortKey(a.payload);
      const kb = getTimelineSortKey(b.payload);
      if (ka !== null && kb !== null) {
        if (ka !== kb) return ascending ? ka - kb : kb - ka;
        return byCreatedDesc(a, b);
      }
      if (ka !== null) return -1;
      if (kb !== null) return 1;
      return byCreatedDesc(a, b);
    });
  }

  // sortMode === 'az': Country A–Z first, then City A–Z, then Place Name A–Z.
  // Pins without a country sort after named countries under "Other".
  return copy.sort((a, b) => {
    const ia = inferCountryAndCity(a.payload);
    const ib = inferCountryAndCity(b.payload);

    if (ia.country && !ib.country) return -1;
    if (!ia.country && ib.country) return 1;

    const countryCmp = ia.country.localeCompare(ib.country, 'en', { sensitivity: 'base' });
    if (countryCmp !== 0) return countryCmp;

    const cityCmp = ia.city.localeCompare(ib.city, 'en', { sensitivity: 'base' });
    if (cityCmp !== 0) return cityCmp;

    return a.payload.placeName.localeCompare(b.payload.placeName, 'en', { sensitivity: 'base' });
  });
}

export function groupPinsByCountry<T extends { payload: MemoryPinPayload }>(
  items: T[],
): Array<{ country: string; items: T[] }> {
  const groups: Array<{ country: string; items: T[] }> = [];
  for (const item of items) {
    const country = inferCountryAndCity(item.payload).country || 'Other';
    const last = groups[groups.length - 1];
    if (last && last.country.localeCompare(country, 'en', { sensitivity: 'base' }) === 0) {
      last.items.push(item);
    } else {
      groups.push({ country, items: [item] });
    }
  }
  return groups;
}

export function projectLatLon(
  lat: number,
  lon: number,
  width = MAP_VIEW_WIDTH,
  height = MAP_VIEW_HEIGHT,
): { x: number; y: number } {
  const clampedLat = Math.max(MAP_LAT_MIN, Math.min(MAP_LAT_MAX, Number.isFinite(lat) ? lat : 0));
  const clampedLon = Math.max(-180, Math.min(180, Number.isFinite(lon) ? lon : 0));
  const x = ((clampedLon + 180) / 360) * width;
  const y = ((MAP_LAT_MAX - clampedLat) / (MAP_LAT_MAX - MAP_LAT_MIN)) * height;
  return { x, y };
}

export function haversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function buildHomeArcPath(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
): string {
  const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  const lift = Math.min(72, Math.max(18, dist * 0.28));
  const mx = (p1.x + p2.x) / 2;
  const my = Math.max(16, (p1.y + p2.y) / 2 - lift);
  return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
}

function clampLat(lat: number): number {
  if (!Number.isFinite(lat)) return 0;
  return Number(Math.max(-85, Math.min(85, lat)).toFixed(2));
}

function clampLon(lon: number): number {
  if (!Number.isFinite(lon)) return 0;
  return Number(Math.max(-180, Math.min(180, lon)).toFixed(2));
}

function sanitizeOptionalString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function sanitizeDateIso(value: unknown): string {
  const s = sanitizeOptionalString(value, 10);
  return /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(s) ? s : '';
}

export function encodeMemoryPinPayload(payload: MemoryPinPayload): string {
  const placeName = sanitizeOptionalString(payload.placeName, 80);
  const city = sanitizeOptionalString(payload.city, 60);
  const country = sanitizeOptionalString(payload.country, 60);
  const dateIso = sanitizeDateIso(payload.dateIso);
  const date = sanitizeOptionalString(payload.date, 32);
  const note = sanitizeOptionalString(payload.note, 240);
  const photoPath = sanitizeOptionalString(payload.photoPath, 180);
  const photoIv = sanitizeOptionalString(payload.photoIv, 64);
  const photoMime = sanitizeOptionalString(payload.photoMime, 64);
  const hasPhoto = Boolean(photoPath && photoIv);
  const reactions = sanitizePinReactions(payload.reactions);

  const clean: MemoryPinPayload = {
    v: 1,
    placeName,
    lat: clampLat(payload.lat),
    lon: clampLon(payload.lon),
    ...(city ? { city } : {}),
    ...(country ? { country } : {}),
    ...(dateIso ? { dateIso } : {}),
    ...(date ? { date } : {}),
    ...(note ? { note } : {}),
    ...(hasPhoto ? { photoPath, photoIv, ...(photoMime ? { photoMime } : {}) } : {}),
    ...(reactions ? { reactions } : {}),
  };
  return JSON.stringify(clean);
}

export function decodeMemoryPinPayload(raw: string): MemoryPinPayload {
  try {
    const parsed = JSON.parse(raw) as Partial<MemoryPinPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { v: 1, placeName: 'Saved spot', lat: 0, lon: 0 };
    }
    const placeName = sanitizeOptionalString(parsed.placeName, 80) || 'Saved spot';
    const city = sanitizeOptionalString(parsed.city, 60);
    const country = sanitizeOptionalString(parsed.country, 60);
    const dateIso = sanitizeDateIso(parsed.dateIso);
    const date = sanitizeOptionalString(parsed.date, 32);
    const note = sanitizeOptionalString(parsed.note, 240);
    const photoPath = sanitizeOptionalString(parsed.photoPath, 180);
    const photoIv = sanitizeOptionalString(parsed.photoIv, 64);
    const photoMime = sanitizeOptionalString(parsed.photoMime, 64);
    const hasPhoto = Boolean(photoPath && photoIv);
    const reactions = sanitizePinReactions(parsed.reactions);

    return {
      v: 1,
      placeName,
      lat: clampLat(typeof parsed.lat === 'number' ? parsed.lat : 0),
      lon: clampLon(typeof parsed.lon === 'number' ? parsed.lon : 0),
      ...(city ? { city } : {}),
      ...(country ? { country } : {}),
      ...(dateIso ? { dateIso } : {}),
      ...(date ? { date } : {}),
      ...(note ? { note } : {}),
      ...(hasPhoto ? { photoPath, photoIv, ...(photoMime ? { photoMime } : {}) } : {}),
      ...(reactions ? { reactions } : {}),
    };
  } catch {
    return { v: 1, placeName: 'Saved spot', lat: 0, lon: 0 };
  }
}
