/**
 * Pure projection, distance, region, and E2EE payload helpers for the
 * Kristance Private Memory Map. Zero DOM dependencies for Node tests.
 */

export type MemoryPinKind = 'visited' | 'dream';

export interface MemoryPinPayload {
  v: 1;
  placeName: string;
  lat: number;
  lon: number;
  date?: string;
  note?: string;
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

export function encodeMemoryPinPayload(payload: MemoryPinPayload): string {
  const placeName = (payload.placeName || '').trim().slice(0, 80);
  const date = typeof payload.date === 'string' ? payload.date.trim().slice(0, 32) : '';
  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 240) : '';
  const clean: MemoryPinPayload = {
    v: 1,
    placeName,
    lat: clampLat(payload.lat),
    lon: clampLon(payload.lon),
    ...(date ? { date } : {}),
    ...(note ? { note } : {}),
  };
  return JSON.stringify(clean);
}

export function decodeMemoryPinPayload(raw: string): MemoryPinPayload {
  try {
    const parsed = JSON.parse(raw) as Partial<MemoryPinPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { v: 1, placeName: 'Saved spot', lat: 0, lon: 0 };
    }
    const placeName =
      typeof parsed.placeName === 'string' && parsed.placeName.trim()
        ? parsed.placeName.trim().slice(0, 80)
        : 'Saved spot';
    const date = typeof parsed.date === 'string' ? parsed.date.trim().slice(0, 32) : '';
    const note = typeof parsed.note === 'string' ? parsed.note.trim().slice(0, 240) : '';
    return {
      v: 1,
      placeName,
      lat: clampLat(typeof parsed.lat === 'number' ? parsed.lat : 0),
      lon: clampLon(typeof parsed.lon === 'number' ? parsed.lon : 0),
      ...(date ? { date } : {}),
      ...(note ? { note } : {}),
    };
  } catch {
    return { v: 1, placeName: 'Saved spot', lat: 0, lon: 0 };
  }
}
