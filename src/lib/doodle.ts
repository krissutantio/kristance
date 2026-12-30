/**
 * Pure vector doodle & sticky-note helpers for Kristance Doodle Board.
 * Zero DOM dependencies so Node tests can run directly against this module.
 */

export type DoodlePaperId = 'linen' | 'butter' | 'blush' | 'espresso';

export interface DoodlePaper {
  id: DoodlePaperId;
  label: string;
  hex: string;
  defaultInk: string;
  isDark: boolean;
}

export const DOODLE_PAPERS: DoodlePaper[] = [
  { id: 'linen', label: 'Linen', hex: '#FFF9F2', defaultInk: '#2D2420', isDark: false },
  { id: 'butter', label: 'Sticky Note', hex: '#FFF4C7', defaultInk: '#2D2420', isDark: false },
  { id: 'blush', label: 'Blush', hex: '#FCE8E6', defaultInk: '#2D2420', isDark: false },
  { id: 'espresso', label: 'Night', hex: '#251F1C', defaultInk: '#FFF9F2', isDark: true },
];

export const DOODLE_INKS = [
  '#2D2420',
  '#D66E63',
  '#5F8D6E',
  '#D99B2B',
  '#4A89B8',
  '#FFF9F2',
] as const;

export const DOODLE_BRUSH_SIZES = [4, 8, 15] as const;

export const MAX_DOODLE_POINTS = 2500;
export const MAX_DOODLE_STAMPS = 30;
export const MIN_POINT_DIST = 6;
export const DOODLE_FRESH_MS = 24 * 60 * 60 * 1000;

export type DoodlePoint = [number, number];

export type DoodleStampKind = 'heart' | 'star' | 'sparkle' | 'flower' | 'paw';

export interface DoodleStamp {
  kind: DoodleStampKind;
  x: number;
  y: number;
  color: string;
  size: number;
  order?: number;
}

export const DOODLE_STAMP_KINDS: Array<{ id: DoodleStampKind; label: string }> = [
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'flower', label: 'Flower' },
  { id: 'paw', label: 'Paw' },
];

export interface DoodleStroke {
  color: string;
  size: number;
  points: DoodlePoint[];
  order?: number;
  isEraser?: boolean;
}

export const DOODLE_QUICK_REACTIONS = ['❤️', '🥹', '😂', '✨'] as const;

export interface DoodlePayload {
  v: 1;
  paper: DoodlePaperId;
  note?: string;
  strokes: DoodleStroke[];
  stamps?: DoodleStamp[];
  reactions?: Record<string, string>;
}

function sanitizeReactionsMap(raw: unknown): Record<string, string> | undefined {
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

function clampCoord(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1000, Math.round(val)));
}

export function getPaperHex(paper: DoodlePaperId): string {
  return DOODLE_PAPERS.find((p) => p.id === paper)?.hex ?? DOODLE_PAPERS[0].hex;
}

export function getPaperInfo(paper: DoodlePaperId): DoodlePaper {
  return DOODLE_PAPERS.find((p) => p.id === paper) ?? DOODLE_PAPERS[0];
}

export function countPayloadPoints(strokes: DoodleStroke[]): number {
  let total = 0;
  for (const s of strokes) {
    total += s.points.length;
  }
  return total;
}

export function appendStrokePoint(
  points: DoodlePoint[],
  x: number,
  y: number,
  totalPointsUsed: number,
): DoodlePoint[] {
  if (totalPointsUsed >= MAX_DOODLE_POINTS) return points;
  const cx = clampCoord(x);
  const cy = clampCoord(y);
  const prev = points[points.length - 1];
  if (prev) {
    const dist = Math.hypot(cx - prev[0], cy - prev[1]);
    if (dist < MIN_POINT_DIST) return points;
  }
  return [...points, [cx, cy]];
}

function sanitizeStamps(raw: unknown): DoodleStamp[] {
  if (!Array.isArray(raw)) return [];
  const clean: DoodleStamp[] = [];
  for (const item of raw) {
    if (clean.length >= MAX_DOODLE_STAMPS) break;
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<DoodleStamp>;
    if (!DOODLE_STAMP_KINDS.some((k) => k.id === s.kind)) continue;
    clean.push({
      kind: s.kind as DoodleStampKind,
      x: clampCoord(typeof s.x === 'number' ? s.x : 500),
      y: clampCoord(typeof s.y === 'number' ? s.y : 500),
      color: typeof s.color === 'string' && s.color.trim() ? s.color : '#D66E63',
      size: Number.isFinite(s.size) ? Math.max(24, Math.min(140, Math.round(s.size as number))) : 64,
      ...(typeof s.order === 'number' && Number.isFinite(s.order) ? { order: Math.round(s.order) } : {}),
    });
  }
  return clean;
}

export function encodeDoodlePayload(payload: DoodlePayload): string {
  const validPaper: DoodlePaperId = DOODLE_PAPERS.some((p) => p.id === payload.paper)
    ? payload.paper
    : 'linen';

  let remaining = MAX_DOODLE_POINTS;
  const cleanStrokes: DoodleStroke[] = [];
  for (const stroke of payload.strokes ?? []) {
    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0 || remaining <= 0) {
      continue;
    }
    const pts: DoodlePoint[] = [];
    for (const pt of stroke.points) {
      if (remaining <= 0) break;
      if (!Array.isArray(pt) || pt.length < 2) continue;
      pts.push([clampCoord(pt[0]), clampCoord(pt[1])]);
      remaining -= 1;
    }
    if (pts.length > 0) {
      cleanStrokes.push({
        color: typeof stroke.color === 'string' && stroke.color.trim() ? stroke.color : '#2D2420',
        size: Number.isFinite(stroke.size) ? Math.max(1, Math.min(40, Math.round(stroke.size))) : 8,
        points: pts,
        ...(typeof stroke.order === 'number' && Number.isFinite(stroke.order)
          ? { order: Math.round(stroke.order) }
          : {}),
        ...(stroke.isEraser ? { isEraser: true } : {}),
      });
    }
  }

  const cleanStamps = sanitizeStamps(payload.stamps);
  const cleanReactions = sanitizeReactionsMap(payload.reactions);
  const trimmedNote = typeof payload.note === 'string' ? payload.note.trim().slice(0, 100) : '';
  const clean: DoodlePayload = {
    v: 1,
    paper: validPaper,
    strokes: cleanStrokes,
    ...(cleanStamps.length > 0 ? { stamps: cleanStamps } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(cleanReactions ? { reactions: cleanReactions } : {}),
  };
  return JSON.stringify(clean);
}

export function decodeDoodlePayload(raw: string): DoodlePayload {
  try {
    const parsed = JSON.parse(raw) as Partial<DoodlePayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { v: 1, paper: 'linen', strokes: [] };
    }
    const validPaper: DoodlePaperId = DOODLE_PAPERS.some((p) => p.id === parsed.paper)
      ? (parsed.paper as DoodlePaperId)
      : 'linen';
    const cleanStrokes: DoodleStroke[] = [];
    if (Array.isArray(parsed.strokes)) {
      for (const stroke of parsed.strokes) {
        if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) continue;
        const pts: DoodlePoint[] = [];
        for (const pt of stroke.points) {
          if (Array.isArray(pt) && pt.length >= 2) {
            pts.push([clampCoord(pt[0]), clampCoord(pt[1])]);
          }
        }
        if (pts.length > 0) {
          cleanStrokes.push({
            color: typeof stroke.color === 'string' ? stroke.color : '#2D2420',
            size: Number.isFinite(stroke.size) ? Math.max(1, Math.min(40, stroke.size)) : 8,
            points: pts,
            ...(typeof stroke.order === 'number' && Number.isFinite(stroke.order)
              ? { order: Math.round(stroke.order) }
              : {}),
            ...(stroke.isEraser ? { isEraser: true } : {}),
          });
        }
      }
    }
    const cleanStamps = sanitizeStamps(parsed.stamps);
    const cleanReactions = sanitizeReactionsMap(parsed.reactions);
    const note = typeof parsed.note === 'string' ? parsed.note.trim().slice(0, 100) : '';
    return {
      v: 1,
      paper: validPaper,
      strokes: cleanStrokes,
      ...(cleanStamps.length > 0 ? { stamps: cleanStamps } : {}),
      ...(note ? { note } : {}),
      ...(cleanReactions ? { reactions: cleanReactions } : {}),
    };
  } catch {
    return { v: 1, paper: 'linen', strokes: [] };
  }
}

export function isDoodleFresh(createdAtIso: string, nowMs: number = Date.now()): boolean {
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) return false;
  return nowMs - createdMs >= -60_000 && nowMs - createdMs < DOODLE_FRESH_MS;
}

function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function findHitStampIndex(
  stamps: DoodleStamp[],
  nx: number,
  ny: number,
  extraPad = 14,
): number {
  for (let i = stamps.length - 1; i >= 0; i -= 1) {
    const s = stamps[i];
    const hitRadius = Math.max(18, s.size / 2 + extraPad);
    if (Math.hypot(nx - s.x, ny - s.y) <= hitRadius) {
      return i;
    }
  }
  return -1;
}

export function findHitStrokeIndex(
  strokes: DoodleStroke[],
  nx: number,
  ny: number,
  extraPad = 18,
): number {
  for (let i = strokes.length - 1; i >= 0; i -= 1) {
    const stroke = strokes[i];
    if (stroke.isEraser) continue;
    const pts = stroke.points;
    if (pts.length === 0) continue;
    const hitRadius = Math.max(16, stroke.size / 2 + extraPad);
    if (pts.length === 1) {
      if (Math.hypot(nx - pts[0][0], ny - pts[0][1]) <= hitRadius) return i;
      continue;
    }
    for (let j = 0; j < pts.length - 1; j += 1) {
      if (distPointToSegment(nx, ny, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= hitRadius) {
        return i;
      }
    }
  }
  return -1;
}

export function findTopHitObject(
  strokes: DoodleStroke[],
  stamps: DoodleStamp[],
  nx: number,
  ny: number,
): { kind: 'stroke' | 'stamp'; index: number } | null {
  const strokeIdx = findHitStrokeIndex(strokes, nx, ny);
  const stampIdx = findHitStampIndex(stamps, nx, ny);
  if (strokeIdx === -1 && stampIdx === -1) return null;
  if (strokeIdx === -1) return { kind: 'stamp', index: stampIdx };
  if (stampIdx === -1) return { kind: 'stroke', index: strokeIdx };

  const strokeOrder = strokes[strokeIdx].order ?? strokeIdx;
  const stampOrder = stamps[stampIdx].order ?? 1_000_000 + stampIdx;
  return stampOrder >= strokeOrder
    ? { kind: 'stamp', index: stampIdx }
    : { kind: 'stroke', index: strokeIdx };
}
