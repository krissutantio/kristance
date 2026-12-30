/**
 * Pure Plushie Room physics, smart-object roaming, personalities, weather dialogue,
 * off-screen away stories, drop-zone snapping, contextual visit dialogue,
 * and 10-kid group photo slot layout helpers.
 * Zero DOM dependencies so Node tests can run directly against this module.
 */

import { PLUSHIE_QUIPS, PLUSHIE_ROSTER, getPlushieInfo, type PlushieId } from './petLogic.ts';

export type RoomDropZone =
  | 'window'
  | 'couch'
  | 'rug'
  | 'floor'
  | 'beanbag'
  | 'pillows'
  | 'hearth';

export type WindowWeatherMood = 'clear' | 'rain' | 'snow' | null;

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

export interface PlushiePersonality {
  trait: string;
  favoriteDecor: string[];
  paceMultiplier: number; // < 1 faster, > 1 slower
  traitQuips: string[];
}

export const PLUSHIE_PERSONALITIES: Record<PlushieId, PlushiePersonality> = {
  rogers: {
    trait: 'Curious explorer',
    favoriteDecor: ['bookshelf', 'cookie_jar', 'window'],
    paceMultiplier: 0.92,
    traitQuips: [
      'Sniffing out hidden snacks!',
      'Checked every shelf twice!',
    ],
  },
  ellie: {
    trait: 'Cozy sunbeam napper',
    favoriteDecor: ['beanbag', 'floor_pillows', 'mini_fireplace'],
    paceMultiplier: 1.12,
    traitQuips: [
      'Warmest pink ears in the loft.',
      'Five more minutes on the cushion?',
    ],
  },
  chubs: {
    trait: 'Loyal snack captain',
    favoriteDecor: ['cookie_jar', 'tea_table', 'cozy_rug'],
    paceMultiplier: 0.96,
    traitQuips: [
      'Tail wagging at maximum speed!',
      'Did someone say cookie crumb?',
    ],
  },
  snowy: {
    trait: 'Stargazing dreamer',
    favoriteDecor: ['window', 'moon_lamp', 'fairy_lights'],
    paceMultiplier: 1.04,
    traitQuips: [
      'Guard duty by the window clouds.',
      'My little wings feel extra sparkly!',
    ],
  },
  miffy: {
    trait: 'Sweet story keeper',
    favoriteDecor: ['bookshelf', 'tea_table', 'window_curtains'],
    paceMultiplier: 1.0,
    traitQuips: [
      'Reading our Polaroids again!',
      'Saving a seat beside me for you.',
    ],
  },
  ella: {
    trait: 'Gentle cuddle host',
    favoriteDecor: ['floor_pillows', 'cozy_rug', 'hanging_ivy'],
    paceMultiplier: 1.14,
    traitQuips: [
      'Big trunk hugs whenever you need.',
      'Watering the hanging ivy in spirit.',
    ],
  },
  charles: {
    trait: 'Vinyl DJ & cool cat',
    favoriteDecor: ['record_player', 'beanbag', 'window'],
    paceMultiplier: 0.88,
    traitQuips: [
      'Spinning the lo-fi side B right now.',
      'That bassline slaps softly.',
    ],
  },
  pammy: {
    trait: 'Cozy hearth baker',
    favoriteDecor: ['mini_fireplace', 'cookie_jar', 'tea_table'],
    paceMultiplier: 1.06,
    traitQuips: [
      'Fresh tea is almost ready!',
      'Toasting marshmallows by the stove.',
    ],
  },
  lanabelle: {
    trait: 'Tiny daydreamer',
    favoriteDecor: ['fairy_lights', 'moon_lamp', 'floor_pillows'],
    paceMultiplier: 0.94,
    traitQuips: [
      'Counting twinkling fairy bulbs!',
      'Hiding in the softest pillow fort.',
    ],
  },
  bows: {
    trait: 'Calm home anchor',
    favoriteDecor: ['cozy_rug', 'potted_plant', 'mini_fireplace'],
    paceMultiplier: 1.22,
    traitQuips: [
      'Slow and steady wins all cuddles.',
      'Keeping the whole crew calm and cozy.',
    ],
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function resolveRoomDropSpot(
  xPct: number,
  yPct: number,
  activeDecor?: string[],
): ResolvedRoomSpot {
  const x = clamp(Number.isFinite(xPct) ? xPct : 50, 10, 90);
  const y = clamp(Number.isFinite(yPct) ? yPct : 76, 42, 91);
  const decorSet = activeDecor ? new Set(activeDecor) : null;

  if (decorSet?.has('mini_fireplace') && x >= 80 && y >= 48 && y < 66) {
    return {
      x: 86,
      y: 58,
      zone: 'hearth',
      zoneLabel: 'the cozy stove',
    };
  }

  if (decorSet?.has('beanbag') && x >= 76 && y >= 66) {
    return {
      x: 84,
      y: 76,
      zone: 'beanbag',
      zoneLabel: 'the cozy beanbag',
    };
  }

  if (decorSet?.has('floor_pillows') && x <= 22 && y >= 68) {
    return {
      x: 14,
      y: 76,
      zone: 'pillows',
      zoneLabel: 'the throw pillows',
    };
  }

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
  beanbag: [
    'Sinking into the beanbag!',
    'Best squish in the house!',
    'Never moving from here!',
  ],
  pillows: [
    'Official pillow fort captain!',
    'So many fluffy cushions!',
    'Cozy corner claimed!',
  ],
  hearth: [
    'Warming my paws by the stove!',
    'Toasty hearth vibes!',
    'Coziest heat in the loft!',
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

const DECOR_ANCHOR_COORDS: Record<string, { x: number; y: number }> = {
  window: { x: 50, y: 46 },
  beanbag: { x: 84, y: 76 },
  floor_pillows: { x: 14, y: 76 },
  mini_fireplace: { x: 86, y: 58 },
  tea_table: { x: 50, y: 80 },
  cozy_rug: { x: 50, y: 84 },
  record_player: { x: 74, y: 59 },
  bookshelf: { x: 76, y: 59 },
  cookie_jar: { x: 58, y: 46 },
  potted_plant: { x: 16, y: 60 },
  moon_lamp: { x: 30, y: 59 },
  fairy_lights: { x: 50, y: 59 },
  hanging_ivy: { x: 22, y: 59 },
  window_curtains: { x: 40, y: 46 },
};

export function pickSmartRoamTarget(params: {
  id: PlushieId;
  activeDecor: string[];
  weatherMood?: WindowWeatherMood;
  currentActors: Record<PlushieId, { x: number; y: number }>;
  tummyLevel?: 0 | 1 | 2 | 3;
  rand?: () => number;
}): { x: number; y: number; targetDecorId?: string; durationScale: number } | null {
  const rand = params.rand ?? Math.random;
  const personality = PLUSHIE_PERSONALITIES[params.id];
  const tummyScale =
    params.tummyLevel === 0 ? 1.22 : params.tummyLevel === 3 ? 0.78 : 1.0;
  const durationScale = Math.max(0.68, Math.min(1.5, personality.paceMultiplier * tummyScale));

  const isTooClose = (nx: number, ny: number) =>
    PLUSHIE_ROSTER.some((other) => {
      if (other.id === params.id) return false;
      const o = params.currentActors[other.id];
      if (!o) return false;
      return Math.hypot((nx - o.x) * 0.9, (ny - o.y) * 1.4) < 13;
    });

  // Build smart-object candidate list (favorite active props + weather-driven spots)
  const activeSet = new Set(params.activeDecor);
  const candidates: string[] = [];
  if (params.weatherMood === 'rain' || params.weatherMood === 'snow') {
    if (activeSet.has('mini_fireplace')) candidates.push('mini_fireplace', 'mini_fireplace');
    candidates.push('window');
  }
  for (const fav of personality.favoriteDecor) {
    if (fav === 'window' || activeSet.has(fav)) {
      candidates.push(fav);
    }
  }

  if (candidates.length > 0 && rand() < 0.58) {
    const pickDecor = candidates[Math.floor(rand() * candidates.length)];
    const anchor = DECOR_ANCHOR_COORDS[pickDecor];
    if (anchor) {
      const nx = clamp(anchor.x + (rand() - 0.5) * 10, 11, 89);
      const ny = clamp(anchor.y + (rand() - 0.5) * 5, 45, 90);
      if (!isTooClose(nx, ny)) {
        return { x: nx, y: ny, targetDecorId: pickDecor, durationScale };
      }
    }
  }

  // Fallback to couch/floor roaming while respecting spacing
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const onCouch = rand() < 0.34;
    const nx = onCouch ? 16 + rand() * 68 : 12 + rand() * 76;
    const ny = onCouch ? 58 + rand() * 3.5 : 72 + rand() * 17;
    if (!isTooClose(nx, ny)) {
      return { x: nx, y: ny, durationScale };
    }
  }
  return null;
}

export function pickContextualPlushieQuip(params: {
  id: PlushieId;
  seq: number;
  partnerName?: string | null;
  visitDays?: number | null;
  tummyLevel?: 0 | 1 | 2 | 3;
  outfitLabel?: string | null;
  weatherMood?: WindowWeatherMood;
}): string {
  const visitLine = computeVisitCountdownQuip(params.partnerName, params.visitDays, params.seq);
  if (visitLine) return visitLine;

  if (params.tummyLevel === 0 && Math.abs(params.seq) % 2 === 0) {
    return 'Psst — my tummy is rumbling for a cookie!';
  }

  if (params.outfitLabel && params.outfitLabel !== 'None' && Math.abs(params.seq) % 4 === 1) {
    return `Feeling so cute in my ${params.outfitLabel}!`;
  }

  if (params.weatherMood === 'rain' && Math.abs(params.seq) % 5 === 2) {
    return 'Listening to the raindrops on the window!';
  }
  if (params.weatherMood === 'snow' && Math.abs(params.seq) % 5 === 2) {
    return 'Snow day! Extra blankets for everyone!';
  }

  const combined = [
    ...PLUSHIE_QUIPS[params.id],
    ...PLUSHIE_PERSONALITIES[params.id].traitQuips,
  ];
  return combined[Math.abs(params.seq) % combined.length];
}

function fnvHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const DECOR_STORY_MAP: Record<string, string> = {
  mini_fireplace: 'warmed their paws by the cozy stove',
  record_player: 'spun vinyl records and danced on the rug',
  cookie_jar: 'sneaked a midnight crumb from the cookie jar',
  beanbag: 'took turns flopping into the cozy beanbag',
  floor_pillows: 'built a tiny cushion fort with the throw pillows',
  tea_table: 'hosted a sleepy tea party on the rug',
  bookshelf: 'admired your Polaroid on the shelf',
  fairy_lights: 'counted the twinkling fairy lights',
  potted_plant: 'said good morning to the potted plant',
};

export function generateAwayStory(params: {
  coupleId: string;
  dateSeed: string;
  activeDecor: string[];
  partnerCity?: string | null;
  weatherMood?: WindowWeatherMood;
}): string {
  const h = fnvHash(`${params.coupleId}:${params.dateSeed}`);
  const firstIdx = h % PLUSHIE_ROSTER.length;
  const secondIdx = (firstIdx + 1 + ((h >> 4) % (PLUSHIE_ROSTER.length - 1))) % PLUSHIE_ROSTER.length;
  const a = getPlushieInfo(PLUSHIE_ROSTER[firstIdx].id).name;
  const b = getPlushieInfo(PLUSHIE_ROSTER[secondIdx].id).name;

  const activeStoryKeys = params.activeDecor.filter((d) => d in DECOR_STORY_MAP);
  const action =
    activeStoryKeys.length > 0
      ? DECOR_STORY_MAP[activeStoryKeys[(h >> 8) % activeStoryKeys.length]]
      : 'shared quiet giggles on the couch';

  const cityShort = params.partnerCity?.split(',')[0]?.trim();
  const weatherTail =
    params.weatherMood === 'rain' && cityShort
      ? ` while it rained in ${cityShort}.`
      : params.weatherMood === 'snow' && cityShort
        ? ` while snow drifted over ${cityShort}.`
        : ' while you were away.';

  return `${a} and ${b} ${action}${weatherTail}`;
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
