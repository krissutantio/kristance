/**
 * Pure Plushie Room physics, drop-zone snapping, contextual visit dialogue,
 * and 10-kid group photo slot layout helpers.
 * Zero DOM dependencies so Node tests can run directly against this module.
 */

import type { PlushieId } from './petLogic';

export type RoomDropZone = 'window' | 'couch' | 'rug' | 'floor';

export interface ResolvedRoomSpot {
  x: number;
  y: number;
  zone: RoomDropZone;
  zoneLabel: string;
}

export interface GroupPhotoSlot {
  id: PlushieId;
  x: number; // center x inside 360x272 SVG
  y: number; // bottom foot y inside 360x272 SVG
  size: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function resolveRoomDropSpot(xPct: number, yPct: number): ResolvedRoomSpot {
  const x = clamp(Number.isFinite(xPct) ? xPct : 50, 10, 90);
  const y = clamp(Number.isFinite(yPct) ? yPct : 76, 42, 91);

  if (y < 51 && x >= 33 && x <= 67) {
    return {
      x: clamp(x, 38, 62),
      y: 46,
      zone: 'window',
      zoneLabel: 'the window seat',
    };
  }

  if (y < 65) {
    return {
      x: clamp(x, 14, 86),
      y: 59.5,
      zone: 'couch',
      zoneLabel: 'the couch',
    };
  }

  const dx = (x - 50) / 36;
  const dy = (y - 83) / 10;
  if (dx * dx + dy * dy <= 1.15) {
    return {
      x,
      y,
      zone: 'rug',
      zoneLabel: 'the cozy rug',
    };
  }

  return {
    x,
    y,
    zone: 'floor',
    zoneLabel: 'the room floor',
  };
}

const DROP_SPOT_QUIPS: Record<RoomDropZone, string[]> = {
  window: [
    'Best view on the window seat!',
    'Sunny windowsill perch!',
    'Cloud-watching duty!',
  ],
  couch: [
    'Dibs on the couch!',
    'Fluffiest cushion spot!',
    'Prime snuggle seat!',
  ],
  rug: [
    'So soft on the cozy rug!',
    'Rug nap time!',
    'Toasty toes right here!',
  ],
  floor: [
    'Exploring the room!',
    'Ready to play!',
    'Checking out this corner!',
  ],
};

export function pickDropSpotQuip(zone: RoomDropZone, seq: number): string {
  const list = DROP_SPOT_QUIPS[zone];
  const idx = Math.abs(seq) % list.length;
  return list[idx];
}

export function computeVisitCountdownQuip(
  partnerName: string | null | undefined,
  visitDays: number | null | undefined,
  seq: number,
): string | null {
  if (typeof visitDays !== 'number' || !Number.isFinite(visitDays)) return null;
  if (visitDays < 0 || visitDays > 30) return null;
  if (Math.abs(seq) % 3 !== 0) return null;

  const who = partnerName?.trim() || 'your partner';
  if (visitDays === 0) {
    return `Today's the day! Give ${who} the biggest hug!`;
  }
  if (visitDays === 1) {
    return `Only 1 sleep till we see ${who}!`;
  }

  const lines = [
    `Only ${visitDays} days till we see ${who}!`,
    `Counting down ${visitDays} sleeps until ${who}!`,
    `Suitcase is almost ready for ${who} (${visitDays}d)!`,
  ];
  const idx = Math.floor(Math.abs(seq) / 3) % lines.length;
  return lines[idx];
}

/**
 * Overlap-free 2-row family portrait inside the 360x272 SVG room frame:
 * 4 kids sitting along the couch back row, 6 kids smiling across the rug front row.
 */
export const GROUP_PHOTO_SLOTS: GroupPhotoSlot[] = [
  { id: 'rogers', x: 78, y: 170, size: 60 },
  { id: 'charles', x: 146, y: 170, size: 60 },
  { id: 'lanabelle', x: 214, y: 170, size: 60 },
  { id: 'miffy', x: 282, y: 170, size: 60 },
  { id: 'ellie', x: 52, y: 234, size: 60 },
  { id: 'ella', x: 103, y: 238, size: 60 },
  { id: 'pammy', x: 154, y: 242, size: 60 },
  { id: 'bows', x: 206, y: 242, size: 60 },
  { id: 'chubs', x: 257, y: 238, size: 60 },
  { id: 'snowy', x: 308, y: 234, size: 60 },
];

export function clampGroupPhotoCoords(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.round(clamp(Number.isFinite(x) ? x : 180, 26, 334) * 10) / 10,
    y: Math.round(clamp(Number.isFinite(y) ? y : 200, 64, 266) * 10) / 10,
  };
}
