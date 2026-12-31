/**
 * Pure virtual pet crew logic for Kristance.
 * Zero DOM dependencies so Node unit tests can run directly against this module.
 */

export type PlushieId =
  | 'rogers'
  | 'ellie'
  | 'chubs'
  | 'snowy'
  | 'miffy'
  | 'ella'
  | 'charles'
  | 'pammy'
  | 'lanabelle'
  | 'bows';

export interface PlushieInfo {
  id: PlushieId;
  name: string;
  species: string;
  note: string;
}

export const PLUSHIE_ROSTER: PlushieInfo[] = [
  { id: 'rogers', name: 'Rogers', species: 'Raccoon', note: 'Grey & white bandit buddy' },
  { id: 'ellie', name: 'Ellie', species: 'Pig', note: 'Big cozy pastel-pink pig' },
  { id: 'chubs', name: 'Chubs', species: 'Dog', note: 'Fluffy cream golden pup' },
  { id: 'snowy', name: 'Snowy', species: 'Dragon', note: 'White dragon with silver wings' },
  { id: 'miffy', name: 'Miffy', species: 'Big Bunny', note: 'Tall fluffy white bunny' },
  { id: 'ella', name: 'Ella', species: 'Elephant', note: 'Shaggy warm taupe elephant' },
  { id: 'charles', name: 'Charles', species: 'Cat', note: 'Sleek black cat, gold eyes' },
  { id: 'pammy', name: 'Pammy', species: 'Panda', note: 'Little round white panda' },
  { id: 'lanabelle', name: 'Lanabelle', species: 'Small Bunny', note: 'Soft shaggy grey floppy bunny' },
  { id: 'bows', name: 'Bows', species: 'Turtle', note: 'Sunny yellow turtle, green shell' },
];

export type ShopCurrency = 'snacks' | 'hearts';

export type OutfitUnlockRule =
  | { kind: 'starter' }
  | { kind: 'streak'; days: number }
  | { kind: 'shop'; cost: number; currency?: ShopCurrency }
  | { kind: 'milestone'; metric: 'clips' | 'feeds'; target: number; hint: string };

export interface PetOutfit {
  id: string;
  label: string;
  icon: string;
  unlock: OutfitUnlockRule;
}

export const STREAK_MILESTONES = [1, 3, 5, 10, 15] as const;

export const PET_OUTFITS: PetOutfit[] = [
  { id: 'none', label: 'Au Naturel', icon: '✨', unlock: { kind: 'starter' } },
  // Both-partner 5-task daily streak outfits (1, 3, 5, 10, 15 days)
  { id: 'bow_tie', label: 'Rosy Bow Tie', icon: '🎀', unlock: { kind: 'streak', days: 1 } },
  { id: 'scarf', label: 'Cozy Scarf', icon: '🧣', unlock: { kind: 'streak', days: 3 } },
  { id: 'flower_crown', label: 'Flower Crown', icon: '🌼', unlock: { kind: 'streak', days: 5 } },
  { id: 'beret', label: 'French Beret', icon: '🎨', unlock: { kind: 'streak', days: 10 } },
  { id: 'crown', label: 'Gold Crown', icon: '👑', unlock: { kind: 'streak', days: 15 } },
  // Snack Shop outfits (spend Cozy Snacks)
  { id: 'beanie', label: 'Knit Beanie', icon: '🧶', unlock: { kind: 'shop', cost: 6, currency: 'snacks' } },
  { id: 'sunglasses', label: 'Cool Shades', icon: '🕶️', unlock: { kind: 'shop', cost: 8, currency: 'snacks' } },
  { id: 'bucket_hat', label: 'Bucket Hat', icon: '👒', unlock: { kind: 'shop', cost: 10, currency: 'snacks' } },
  { id: 'headphones', label: 'Headphones', icon: '🎧', unlock: { kind: 'shop', cost: 14, currency: 'snacks' } },
  // Heart Shop outfits (spend Cuddle Hearts!)
  { id: 'sprout', label: 'Tiny Sprout', icon: '🌱', unlock: { kind: 'shop', cost: 45, currency: 'hearts' } },
  { id: 'bandana', label: 'Cozy Bandana', icon: '🧣', unlock: { kind: 'shop', cost: 75, currency: 'hearts' } },
  { id: 'round_glasses', label: 'Round Specs', icon: '👓', unlock: { kind: 'shop', cost: 110, currency: 'hearts' } },
  { id: 'ribbon_bow', label: 'Oversized Bow', icon: '🎀', unlock: { kind: 'shop', cost: 150, currency: 'hearts' } },
  { id: 'heart_shades', label: 'Heart Shades', icon: '💗', unlock: { kind: 'shop', cost: 220, currency: 'hearts' } },
  { id: 'earmuffs', label: 'Fluffy Earmuffs', icon: '🎧', unlock: { kind: 'shop', cost: 300, currency: 'hearts' } },
  { id: 'frog_hat', label: 'Frog Hat', icon: '🐸', unlock: { kind: 'shop', cost: 450, currency: 'hearts' } },
  { id: 'cat_beanie', label: 'Cat-Ear Beanie', icon: '🐱', unlock: { kind: 'shop', cost: 600, currency: 'hearts' } },
  { id: 'sailor_collar', label: 'Sailor Collar', icon: '⚓', unlock: { kind: 'shop', cost: 850, currency: 'hearts' } },
  { id: 'boba_buddy', label: 'Boba Cup', icon: '🧋', unlock: { kind: 'shop', cost: 1200, currency: 'hearts' } },
  { id: 'cowboy_hat', label: 'Cowboy Hat', icon: '🤠', unlock: { kind: 'shop', cost: 1800, currency: 'hearts' } },
  { id: 'straw_hat', label: 'Straw Sun Hat', icon: '👒', unlock: { kind: 'shop', cost: 2500, currency: 'hearts' } },
  { id: 'witch_hat', label: 'Wizard Hat', icon: '🪄', unlock: { kind: 'shop', cost: 4000, currency: 'hearts' } },
  { id: 'angel_halo', label: 'Golden Halo', icon: '😇', unlock: { kind: 'shop', cost: 7500, currency: 'hearts' } },
  // Activity milestone outfits
  {
    id: 'party_hat',
    label: 'Party Hat',
    icon: '🥳',
    unlock: { kind: 'milestone', metric: 'clips', target: 1, hint: 'Post your 1st clip' },
  },
  {
    id: 'chef_hat',
    label: 'Tiny Chef Hat',
    icon: '👨‍🍳',
    unlock: { kind: 'milestone', metric: 'feeds', target: 10, hint: 'Feed the crew 10×' },
  },
];

export const DAILY_TASK_TARGETS = {
  ootd: 1,
  clips: 2,
  feeds: 2,
} as const;

export interface DailyTaskProgress {
  ootd: number;
  clips: number;
  feeds: number;
}

export type DailyTaskMap = Record<string, Record<string, DailyTaskProgress>>;

export interface PartnerDailySummary {
  ootd: number;
  clips: number;
  feeds: number;
  completedCount: number;
  isComplete: boolean;
}

export function getPlushieInfo(id: string): PlushieInfo {
  return PLUSHIE_ROSTER.find((p) => p.id === id) ?? PLUSHIE_ROSTER[0];
}

export function getOutfitInfo(id: string): PetOutfit {
  return PET_OUTFITS.find((o) => o.id === id) ?? PET_OUTFITS[0];
}

export function getPlushieOutfit(
  petState: { equipped_outfit?: string; plushie_outfits?: Record<string, string> | null },
  id: PlushieId,
): string {
  const map = petState.plushie_outfits;
  if (map && typeof map[id] === 'string' && map[id].trim()) {
    return map[id];
  }
  return 'none';
}

export function buildClipClaimKey(userId: string, localDate: string, hourSlot: number): string {
  return `clip:${userId}:${localDate}:${hourSlot}`;
}

export function buildOotdClaimKey(userId: string, localDate: string): string {
  return `ootd:${userId}:${localDate}`;
}

export function buildBothBonusClaimKey(localDate: string): string {
  return `both_bonus:${localDate}`;
}

export function getPartnerDailyProgress(
  dailyTasks: DailyTaskMap | null | undefined,
  localDate: string,
  userId: string,
): PartnerDailySummary {
  const raw = dailyTasks?.[localDate]?.[userId];
  const ootd = Math.max(0, Math.min(DAILY_TASK_TARGETS.ootd, raw?.ootd ?? 0));
  const clips = Math.max(0, Math.min(DAILY_TASK_TARGETS.clips, raw?.clips ?? 0));
  const feeds = Math.max(0, Math.min(DAILY_TASK_TARGETS.feeds, raw?.feeds ?? 0));
  const completedCount = ootd + clips + feeds;
  return {
    ootd,
    clips,
    feeds,
    completedCount,
    isComplete: completedCount >= 5,
  };
}

export function previousDateString(localDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) return localDate;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month, day));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export function pruneDailyTasks(
  dailyTasks: DailyTaskMap | null | undefined,
  referenceDate: string,
  keepDays = 7,
): DailyTaskMap {
  if (!dailyTasks) return {};
  let cutoff = referenceDate;
  for (let i = 1; i < keepDays; i += 1) {
    cutoff = previousDateString(cutoff);
  }
  const next: DailyTaskMap = {};
  for (const [dateKey, perUser] of Object.entries(dailyTasks)) {
    if (dateKey >= cutoff) {
      next[dateKey] = perUser;
    }
  }
  return next;
}

export function getActiveStreakDays(
  streakDays: number,
  lastStreakDate: string | null | undefined,
  todayDate: string,
): number {
  if (!streakDays || streakDays <= 0 || !lastStreakDate) return 0;
  const yesterday = previousDateString(todayDate);
  const twoDaysAgo = previousDateString(yesterday);
  if (lastStreakDate === todayDate) return streakDays;
  // Soft 1-day grace cushion so a busy/travel day never guilt-resets a shared streak
  if (lastStreakDate === yesterday || lastStreakDate === twoDaysAgo) return streakDays;
  // Partner in a timezone ahead of us may already have completed tomorrow's date
  if (lastStreakDate > todayDate) return streakDays;
  return 0;
}

export function getNextStreakOutfit(unlockedOutfits: string[]): PetOutfit | null {
  const unlocked = new Set(['none', ...unlockedOutfits]);
  const streakOutfits = PET_OUTFITS.filter(
    (o): o is PetOutfit & { unlock: { kind: 'streak'; days: number } } =>
      o.unlock.kind === 'streak',
  ).sort((a, b) => a.unlock.days - b.unlock.days);
  return streakOutfits.find((o) => !unlocked.has(o.id)) ?? null;
}

export interface DailyTaskEventResult {
  nextDailyTasks: DailyTaskMap;
  nextStreakDays: number;
  nextBestStreak: number;
  nextLastStreakDate: string | null;
  streakIncremented: boolean;
  newlyUnlockedIds: string[];
  userTaskCount: number;
}

export function applyDailyTaskEvent(params: {
  dailyTasks: DailyTaskMap | null | undefined;
  localDate: string;
  userId: string;
  partnerIds: string[];
  taskType: 'ootd' | 'clip' | 'feed';
  streakDays: number;
  bestStreakDays: number;
  lastStreakDate: string | null | undefined;
  unlockedOutfits: string[];
}): DailyTaskEventResult {
  const nextDailyTasks: DailyTaskMap = {};
  if (params.dailyTasks) {
    for (const [dKey, perUser] of Object.entries(params.dailyTasks)) {
      nextDailyTasks[dKey] = {};
      for (const [uKey, prog] of Object.entries(perUser)) {
        nextDailyTasks[dKey][uKey] = {
          ootd: prog?.ootd ?? 0,
          clips: prog?.clips ?? 0,
          feeds: prog?.feeds ?? 0,
        };
      }
    }
  }

  const dayBucket = nextDailyTasks[params.localDate] ?? {};
  const existing = dayBucket[params.userId] ?? { ootd: 0, clips: 0, feeds: 0 };
  const updated: DailyTaskProgress = { ...existing };

  if (params.taskType === 'ootd') updated.ootd += 1;
  else if (params.taskType === 'clip') updated.clips += 1;
  else updated.feeds += 1;

  dayBucket[params.userId] = updated;
  nextDailyTasks[params.localDate] = dayBucket;

  const pruned = pruneDailyTasks(nextDailyTasks, params.localDate, 7);
  const userSummary = getPartnerDailyProgress(pruned, params.localDate, params.userId);

  const distinctPartners = [...new Set(params.partnerIds.filter(Boolean))];
  const bothComplete =
    distinctPartners.length >= 2 &&
    distinctPartners.every((pid) => getPartnerDailyProgress(pruned, params.localDate, pid).isComplete);

  let nextStreakDays = Math.max(0, params.streakDays || 0);
  let nextBestStreak = Math.max(nextStreakDays, params.bestStreakDays || 0);
  let nextLastStreakDate = params.lastStreakDate ?? null;
  let streakIncremented = false;
  const newlyUnlockedIds: string[] = [];

  if (
    bothComplete &&
    nextLastStreakDate !== params.localDate &&
    (!nextLastStreakDate || params.localDate > nextLastStreakDate)
  ) {
    const yesterday = previousDateString(params.localDate);
    const twoDaysAgo = previousDateString(yesterday);
    nextStreakDays =
      nextLastStreakDate === yesterday || nextLastStreakDate === twoDaysAgo
        ? nextStreakDays + 1
        : 1;
    nextBestStreak = Math.max(nextBestStreak, nextStreakDays);
    nextLastStreakDate = params.localDate;
    streakIncremented = true;

    const unlockedSet = new Set(['none', ...params.unlockedOutfits]);
    for (const outfit of PET_OUTFITS) {
      if (
        outfit.unlock.kind === 'streak' &&
        outfit.unlock.days <= nextStreakDays &&
        !unlockedSet.has(outfit.id)
      ) {
        newlyUnlockedIds.push(outfit.id);
      }
    }
  }

  return {
    nextDailyTasks: pruned,
    nextStreakDays,
    nextBestStreak,
    nextLastStreakDate,
    streakIncremented,
    newlyUnlockedIds,
    userTaskCount: userSummary.completedCount,
  };
}

export function checkMilestoneUnlocks(params: {
  clipRewardCount: number;
  totalFed: number;
  unlockedOutfits: string[];
}): string[] {
  const unlockedSet = new Set(['none', ...params.unlockedOutfits]);
  const newlyUnlocked: string[] = [];
  for (const outfit of PET_OUTFITS) {
    if (outfit.unlock.kind !== 'milestone' || unlockedSet.has(outfit.id)) continue;
    if (outfit.unlock.metric === 'clips' && params.clipRewardCount >= outfit.unlock.target) {
      newlyUnlocked.push(outfit.id);
    }
    if (outfit.unlock.metric === 'feeds' && params.totalFed >= outfit.unlock.target) {
      newlyUnlocked.push(outfit.id);
    }
  }
  return newlyUnlocked;
}

export function computeShopPurchase(params: {
  foodCount: number;
  heartsCount?: number;
  unlockedOutfits: string[];
  outfitId: string;
}): {
  nextFoodCount: number;
  nextHeartsCount: number;
  nextUnlockedOutfits: string[];
  outfit: PetOutfit;
} {
  const outfit = PET_OUTFITS.find((o) => o.id === params.outfitId);
  if (!outfit) {
    throw new Error('Outfit not found.');
  }
  if (outfit.unlock.kind !== 'shop') {
    throw new Error(`${outfit.label} cannot be bought in the Snack Shop.`);
  }
  const currentSet = new Set(['none', ...params.unlockedOutfits]);
  if (currentSet.has(outfit.id)) {
    throw new Error(`${outfit.label} is already unlocked.`);
  }
  const currency: ShopCurrency = outfit.unlock.currency ?? 'snacks';
  const hearts = Math.max(0, params.heartsCount ?? 0);
  if (currency === 'hearts') {
    if (hearts < outfit.unlock.cost) {
      throw new Error(
        `Need ${outfit.unlock.cost} hearts for ${outfit.label} (${hearts} available).`,
      );
    }
    currentSet.add(outfit.id);
    return {
      nextFoodCount: params.foodCount,
      nextHeartsCount: hearts - outfit.unlock.cost,
      nextUnlockedOutfits: [...currentSet],
      outfit,
    };
  }
  if (params.foodCount < outfit.unlock.cost) {
    throw new Error(
      `Need ${outfit.unlock.cost} snacks for ${outfit.label} (${params.foodCount} available).`,
    );
  }
  currentSet.add(outfit.id);
  return {
    nextFoodCount: params.foodCount - outfit.unlock.cost,
    nextHeartsCount: hearts,
    nextUnlockedOutfits: [...currentSet],
    outfit,
  };
}

export interface PetMoodResult {
  mood: 'happy' | 'napping' | 'packing';
  packingStage: 0 | 1 | 2 | 3;
  daysUntilVisit: number | null;
  statusLabel: string;
  statusMessage: string;
}

const NAP_THRESHOLD_MS = 24 * 60 * 60 * 1000;

export function computePetMood(params: {
  lastActivityAt: string | null;
  nextVisitAt: string | null;
  nowMs?: number;
}): PetMoodResult {
  const nowMs = params.nowMs ?? Date.now();
  const lastMs = params.lastActivityAt ? new Date(params.lastActivityAt).getTime() : 0;
  const isNapping = !lastMs || nowMs - lastMs > NAP_THRESHOLD_MS;

  let daysUntilVisit: number | null = null;
  let packingStage: 0 | 1 | 2 | 3 = 0;

  if (params.nextVisitAt) {
    const visitMs = new Date(params.nextVisitAt).getTime();
    const diffMs = visitMs - nowMs;
    if (diffMs >= -12 * 3_600_000) {
      daysUntilVisit = Math.max(0, Math.ceil(diffMs / 86_400_000));
      if (daysUntilVisit <= 2) packingStage = 3;
      else if (daysUntilVisit <= 7) packingStage = 2;
      else if (daysUntilVisit <= 14) packingStage = 1;
    }
  }

  // The crew never dies or gets sick — when quiet, they simply nap!
  if (isNapping) {
    return {
      mood: 'napping',
      packingStage,
      daysUntilVisit,
      statusLabel: 'Napping',
      statusMessage:
        packingStage > 0
          ? `Having a cozy nap next to the suitcase (${daysUntilVisit}d to go!)`
          : 'Curled up for a peaceful nap until your next moment.',
    };
  }

  if (packingStage > 0) {
    const label = packingStage === 3 ? 'Almost time!' : `Packing (${daysUntilVisit}d)`;
    const msg =
      packingStage === 3
        ? 'Zipping up the suitcase — you’re about to be together!'
        : packingStage === 2
          ? 'Tucking tiny sweaters and snacks into the suitcase!'
          : 'Just pulled out the suitcase to start planning!';
    return {
      mood: 'packing',
      packingStage,
      daysUntilVisit,
      statusLabel: label,
      statusMessage: msg,
    };
  }

  return {
    mood: 'happy',
    packingStage: 0,
    daysUntilVisit,
    statusLabel: 'Happy',
    statusMessage: 'All 10 kids are hanging out happily together!',
  };
}

export interface ClipRewardResult {
  nextFoodCount: number;
  nextClipRewardCount: number;
  nextUnlockedOutfits: string[];
  nextLastBonusDate: string | null;
  foodEarned: number;
  gotBothBonus: boolean;
  unlockedOutfitIds: string[];
}

export function computeClipReward(params: {
  foodCount: number;
  clipRewardCount: number;
  unlockedOutfits: string[];
  bothPostedToday: boolean;
  lastBonusDate: string | null;
  localDate: string;
}): ClipRewardResult {
  let foodEarned = 3;
  const nextClipRewardCount = params.clipRewardCount + 1;
  const nextUnlockedOutfits = [...new Set(['none', ...params.unlockedOutfits])];
  const unlockedOutfitIds = checkMilestoneUnlocks({
    clipRewardCount: nextClipRewardCount,
    totalFed: 0,
    unlockedOutfits: nextUnlockedOutfits,
  });
  for (const id of unlockedOutfitIds) {
    if (!nextUnlockedOutfits.includes(id)) nextUnlockedOutfits.push(id);
  }

  let gotBothBonus = false;
  let nextLastBonusDate = params.lastBonusDate;
  if (params.bothPostedToday && params.lastBonusDate !== params.localDate) {
    gotBothBonus = true;
    foodEarned += 5;
    nextLastBonusDate = params.localDate;
  }

  return {
    nextFoodCount: params.foodCount + foodEarned,
    nextClipRewardCount,
    nextUnlockedOutfits,
    nextLastBonusDate,
    foodEarned,
    gotBothBonus,
    unlockedOutfitIds,
  };
}

export interface OotdRewardResult {
  nextFoodCount: number;
  foodEarned: number;
}

export function computeOotdReward(params: {
  foodCount: number;
}): OotdRewardResult {
  return {
    nextFoodCount: params.foodCount + 4,
    foodEarned: 4,
  };
}

// ---------------------------------------------------------------------------
// V2 Step 3: Immersive Plushie Room — Themes, Decor, Time-of-Day & Quips
// ---------------------------------------------------------------------------

export type RoomThemeId =
  | 'linen_loft'
  | 'starlight_attic'
  | 'sunlit_greenhouse'
  | 'sakura_tatami'
  | 'midnight_observatory'
  | 'rainy_cabin'
  | 'picnic_meadow';

export interface RoomTheme {
  id: RoomThemeId;
  label: string;
  subtitle: string;
  cost: number;
  currency?: ShopCurrency;
  palette: {
    wallTop: string;
    wallBot: string;
    floorTop: string;
    floorBot: string;
    bench: string;
    benchEdge: string;
    rug: string;
    rugRim: string;
    border: string;
  };
}

export const ROOM_THEMES: RoomTheme[] = [
  {
    id: 'linen_loft',
    label: 'Linen Loft',
    subtitle: 'Warm cream walls & oak floor',
    cost: 0,
    palette: {
      wallTop: '#fff6ec',
      wallBot: '#f5e6d8',
      floorTop: '#ead5c3',
      floorBot: '#e1c5ae',
      bench: '#d7c2b0',
      benchEdge: '#bea38d',
      rug: '#f7ece2',
      rugRim: '#e0cbb8',
      border: '#e8d6c6',
    },
  },
  {
    id: 'starlight_attic',
    label: 'Starlight Attic',
    subtitle: 'Cozy dusk blue & warm timber',
    cost: 8,
    palette: {
      wallTop: '#2a3048',
      wallBot: '#39405b',
      floorTop: '#514138',
      floorBot: '#41332c',
      bench: '#5f5368',
      benchEdge: '#473c4f',
      rug: '#49425a',
      rugRim: '#71658a',
      border: '#3e4461',
    },
  },
  {
    id: 'sunlit_greenhouse',
    label: 'Sunlit Conservatory',
    subtitle: 'Soft sage walls & sunlit tile',
    cost: 10,
    palette: {
      wallTop: '#eef6ee',
      wallBot: '#dbeadd',
      floorTop: '#e3dbc8',
      floorBot: '#d3c9b2',
      bench: '#c8d6c0',
      benchEdge: '#a2b798',
      rug: '#f4efe2',
      rugRim: '#c9be9e',
      border: '#cde0d0',
    },
  },
  {
    id: 'sakura_tatami',
    label: 'Blossom Tea Room',
    subtitle: 'Petal blush walls & tatami mat',
    cost: 12,
    palette: {
      wallTop: '#fdf0f1',
      wallBot: '#f4dfe2',
      floorTop: '#e7dec2',
      floorBot: '#d9cea9',
      bench: '#e8ced3',
      benchEdge: '#cfa8af',
      rug: '#fff5f6',
      rugRim: '#e8b8c0',
      border: '#ebd2d6',
    },
  },
  {
    id: 'midnight_observatory',
    label: 'Midnight Observatory',
    subtitle: 'Deep navy walls & starlight trim',
    cost: 500,
    currency: 'hearts',
    palette: {
      wallTop: '#17223b',
      wallBot: '#243354',
      floorTop: '#3a3244',
      floorBot: '#2b2536',
      bench: '#495a7d',
      benchEdge: '#334161',
      rug: '#2c3b5e',
      rugRim: '#d8b878',
      border: '#35486e',
    },
  },
  {
    id: 'rainy_cabin',
    label: 'Rainy Day Cabin',
    subtitle: 'Warm cedar walls & gentle rain',
    cost: 1200,
    currency: 'hearts',
    palette: {
      wallTop: '#6e503b',
      wallBot: '#593e2d',
      floorTop: '#493428',
      floorBot: '#3a281e',
      bench: '#3e5d4e',
      benchEdge: '#2c4539',
      rug: '#efe4d6',
      rugRim: '#b89c82',
      border: '#634836',
    },
  },
  {
    id: 'picnic_meadow',
    label: 'Picnic Meadow',
    subtitle: 'Sunlit sky & breezy garden',
    cost: 2400,
    currency: 'hearts',
    palette: {
      wallTop: '#e8f4fb',
      wallBot: '#f9f2df',
      floorTop: '#cfe4c1',
      floorBot: '#b5d3a3',
      bench: '#efe2ce',
      benchEdge: '#cfb899',
      rug: '#fbf0ec',
      rugRim: '#df8e86',
      border: '#bdd6ae',
    },
  },
];

export type RoomDecorId =
  | 'fairy_lights'
  | 'cozy_rug'
  | 'potted_plant'
  | 'tea_table'
  | 'bookshelf'
  | 'record_player'
  | 'window_curtains'
  | 'wall_garland'
  | 'hanging_ivy'
  | 'moon_lamp'
  | 'floor_pillows'
  | 'cookie_jar'
  | 'beanbag'
  | 'mini_fireplace';

export interface RoomDecorItem {
  id: RoomDecorId;
  label: string;
  subtitle: string;
  cost: number;
  currency?: ShopCurrency;
}

export const ROOM_DECOR_ITEMS: RoomDecorItem[] = [
  { id: 'fairy_lights', label: 'Fairy Lights', subtitle: 'Warm amber string lights', cost: 0 },
  { id: 'cozy_rug', label: 'Woven Rug', subtitle: 'Soft oval rug for lounging', cost: 0 },
  { id: 'potted_plant', label: 'Monstera Plant', subtitle: 'Leafy green corner buddy', cost: 4 },
  { id: 'tea_table', label: 'Tea Table', subtitle: 'Low table with two warm mugs', cost: 5 },
  { id: 'bookshelf', label: 'Polaroid Shelf', subtitle: 'Wall shelf with your own custom Polaroid', cost: 6 },
  { id: 'record_player', label: 'Record Player', subtitle: 'Turntable playing gentle tunes', cost: 7 },
  { id: 'window_curtains', label: 'Linen Curtains', subtitle: 'Soft drapes framing the window', cost: 80, currency: 'hearts' },
  { id: 'wall_garland', label: 'Pennant Garland', subtitle: 'Pastel triangles on the wall', cost: 140, currency: 'hearts' },
  { id: 'hanging_ivy', label: 'Hanging Ivy', subtitle: 'Macramé planter with trailing leaves', cost: 240, currency: 'hearts' },
  { id: 'moon_lamp', label: 'Moon Wall Lamp', subtitle: 'Glowing crescent sconce', cost: 380, currency: 'hearts' },
  { id: 'floor_pillows', label: 'Throw Pillows', subtitle: 'Cozy cushion stack on the left', cost: 550, currency: 'hearts' },
  { id: 'cookie_jar', label: 'Cookie Jar', subtitle: 'Glass jar on the windowsill', cost: 800, currency: 'hearts' },
  { id: 'beanbag', label: 'Cozy Beanbag', subtitle: 'Plump lounge beanbag in the corner', cost: 1400, currency: 'hearts' },
  { id: 'mini_fireplace', label: 'Cozy Stove', subtitle: 'Warm flickering mini hearth', cost: 3200, currency: 'hearts' },
];

export const SHELF_POLAROID_KEY = '_shelf_polaroid';

export interface ShelfPolaroidMeta {
  v: 1;
  path: string;
  iv: string;
  mime: string;
}

export function buildShelfPolaroidStoragePath(coupleId: string, photoId: string): string {
  return `${coupleId}/shelf/${photoId}.enc`;
}

export function encodeShelfPolaroidMeta(meta: ShelfPolaroidMeta): string {
  return JSON.stringify(meta);
}

export function parseShelfPolaroidMeta(
  plushieOutfits?: Record<string, string> | null,
): ShelfPolaroidMeta | null {
  const raw = plushieOutfits?.[SHELF_POLAROID_KEY];
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ShelfPolaroidMeta>;
    if (
      parsed &&
      parsed.v === 1 &&
      typeof parsed.path === 'string' &&
      parsed.path.trim() &&
      typeof parsed.iv === 'string' &&
      parsed.iv.trim()
    ) {
      return {
        v: 1,
        path: parsed.path.trim(),
        iv: parsed.iv.trim(),
        mime:
          typeof parsed.mime === 'string' && parsed.mime.trim()
            ? parsed.mime.trim()
            : 'image/jpeg',
      };
    }
  } catch {
    // Ignore malformed value
  }
  return null;
}

export const PLUSHIE_QUIPS: Record<PlushieId, string[]> = {
  rogers: ['Saving snacks for later!', 'Bandit patrol: all cozy.', 'Did someone say treats?'],
  ellie: ['Snuggle pile right here!', 'Flat pig = happiest pig.', 'Sending big pink hugs!'],
  chubs: ['Tail wagging so fast!', 'Ready for walkies together.', 'Best boy reporting in!'],
  snowy: ['Guarding our cozy room!', 'Tiny dragon zoomies!', 'Warm wings ready for hugs.'],
  miffy: ['Counting down the days!', 'Keeping everyone calm.', 'Softest ears on watch.'],
  ella: ['Never forgets your smile.', 'Cozy trunk boop!', 'Big ears, bigger love.'],
  charles: ['Purring softly...', 'Watching the window sky.', 'Claimed the warmest spot!'],
  pammy: ['Chubby cheeks mode: ON.', 'Want a tiny bamboo snack?', 'Rolling over for pets!'],
  lanabelle: ['Floppy ears wiggle!', 'Hopping into your pocket.', 'Sweetest tiny cuddle.'],
  bows: ['Slow & cozy wins!', 'Shell polished & ready.', 'Sunny turtle vibes only!'],
};

export function pickPlushieQuip(id: PlushieId, seedIndex = 0): string {
  const lines = PLUSHIE_QUIPS[id] ?? PLUSHIE_QUIPS.rogers;
  const idx = Math.abs(Math.floor(seedIndex)) % lines.length;
  return lines[idx];
}

export type TimeOfDayBucket = 'morning' | 'afternoon' | 'evening' | 'night';

export function getTimeOfDayBucket(hour: number): TimeOfDayBucket {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h <= 11) return 'morning';
  if (h >= 12 && h <= 16) return 'afternoon';
  if (h >= 17 && h <= 20) return 'evening';
  return 'night';
}

export function getRoomThemeInfo(id: string | undefined | null): RoomTheme {
  return ROOM_THEMES.find((t) => t.id === id) ?? ROOM_THEMES[0];
}

export function computeThemePurchase(params: {
  foodCount: number;
  heartsCount?: number;
  unlockedThemes: string[];
  themeId: string;
}): {
  nextFoodCount: number;
  nextHeartsCount: number;
  nextUnlockedThemes: string[];
  theme: RoomTheme;
} {
  const theme = ROOM_THEMES.find((t) => t.id === params.themeId);
  if (!theme) throw new Error('Room theme not found.');
  const set = new Set(['linen_loft', ...params.unlockedThemes]);
  if (set.has(theme.id)) throw new Error(`${theme.label} is already unlocked.`);
  const currency: ShopCurrency = theme.currency ?? 'snacks';
  const hearts = Math.max(0, params.heartsCount ?? 0);
  if (currency === 'hearts') {
    if (hearts < theme.cost) {
      throw new Error(`Need ${theme.cost} hearts for ${theme.label} (${hearts} available).`);
    }
    set.add(theme.id);
    return {
      nextFoodCount: params.foodCount,
      nextHeartsCount: hearts - theme.cost,
      nextUnlockedThemes: [...set],
      theme,
    };
  }
  if (params.foodCount < theme.cost) {
    throw new Error(`Need ${theme.cost} snacks for ${theme.label} (${params.foodCount} available).`);
  }
  set.add(theme.id);
  return {
    nextFoodCount: params.foodCount - theme.cost,
    nextHeartsCount: hearts,
    nextUnlockedThemes: [...set],
    theme,
  };
}

export function computeDecorPurchase(params: {
  foodCount: number;
  heartsCount?: number;
  unlockedDecor: string[];
  decorId: string;
}): {
  nextFoodCount: number;
  nextHeartsCount: number;
  nextUnlockedDecor: string[];
  decor: RoomDecorItem;
} {
  const decor = ROOM_DECOR_ITEMS.find((d) => d.id === params.decorId);
  if (!decor) throw new Error('Room decor item not found.');
  const set = new Set(['fairy_lights', 'cozy_rug', ...params.unlockedDecor]);
  if (set.has(decor.id)) throw new Error(`${decor.label} is already unlocked.`);
  const currency: ShopCurrency = decor.currency ?? 'snacks';
  const hearts = Math.max(0, params.heartsCount ?? 0);
  if (currency === 'hearts') {
    if (hearts < decor.cost) {
      throw new Error(`Need ${decor.cost} hearts for ${decor.label} (${hearts} available).`);
    }
    set.add(decor.id);
    return {
      nextFoodCount: params.foodCount,
      nextHeartsCount: hearts - decor.cost,
      nextUnlockedDecor: [...set],
      decor,
    };
  }
  if (params.foodCount < decor.cost) {
    throw new Error(`Need ${decor.cost} snacks for ${decor.label} (${params.foodCount} available).`);
  }
  set.add(decor.id);
  return {
    nextFoodCount: params.foodCount - decor.cost,
    nextHeartsCount: hearts,
    nextUnlockedDecor: [...set],
    decor,
  };
}

export function toggleActiveDecor(
  activeDecor: string[],
  unlockedDecor: string[],
  decorId: string,
): string[] {
  const unlocked = new Set(['fairy_lights', 'cozy_rug', ...unlockedDecor]);
  if (!unlocked.has(decorId)) return activeDecor;
  const active = new Set(activeDecor);
  if (active.has(decorId)) active.delete(decorId);
  else active.add(decorId);
  return [...active];
}

// ---------------------------------------------------------------------------
// Phase B: Interactive Cozy Care Economy (Hearts & Cuddle Power Upgrades)
// ---------------------------------------------------------------------------

export type CareUpgradeId =
  | 'soft_paws'
  | 'cozy_blanket'
  | 'snack_crumb_joy'
  | 'lullaby_box'
  | 'snuggle_pile';

export interface CareUpgradeItem {
  id: CareUpgradeId;
  label: string;
  subtitle: string;
  effectLabel: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
}

export const CARE_UPGRADES: CareUpgradeItem[] = [
  {
    id: 'soft_paws',
    label: 'Fluffier Hugs',
    subtitle: 'Every tap gives extra cozy warmth',
    effectLabel: '+1 heart per cuddle tap',
    baseCost: 15,
    costGrowth: 1.65,
    maxLevel: 25,
  },
  {
    id: 'cozy_blanket',
    label: 'Heart Magnet',
    subtitle: 'Answering cuddle requests pays huge',
    effectLabel: '+5 hearts per cuddle bubble',
    baseCost: 30,
    costGrowth: 1.7,
    maxLevel: 20,
  },
  {
    id: 'snack_crumb_joy',
    label: 'Happy Tummies',
    subtitle: 'Bigger joy every time you share a snack',
    effectLabel: '+15 hearts per snack fed',
    baseCost: 45,
    costGrowth: 1.75,
    maxLevel: 15,
  },
  {
    id: 'lullaby_box',
    label: 'Music Box',
    subtitle: 'Crew gathers hearts while you are away (12h cap)',
    effectLabel: '+2 hearts/min while away',
    baseCost: 60,
    costGrowth: 1.8,
    maxLevel: 20,
  },
  {
    id: 'snuggle_pile',
    label: 'Snuggle Pile',
    subtitle: 'All 10 kids multiply every heart together',
    effectLabel: '+25% to all hearts earned',
    baseCost: 180,
    costGrowth: 2.1,
    maxLevel: 10,
  },
];

export function getCareUpgradeLevel(
  upgrades: Record<string, number> | null | undefined,
  id: CareUpgradeId,
): number {
  const item = CARE_UPGRADES.find((u) => u.id === id);
  if (!item || !upgrades) return 0;
  const raw = upgrades[id];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(item.maxLevel, Math.floor(raw)));
}

export function getCareUpgradeCost(id: CareUpgradeId, currentLevel: number): number {
  const item = CARE_UPGRADES.find((u) => u.id === id);
  if (!item) return 0;
  const safeLevel = Math.max(0, Math.floor(currentLevel));
  return Math.round(item.baseCost * Math.pow(item.costGrowth, safeLevel));
}

export interface CareStats {
  multiplier: number;
  heartsPerTap: number;
  heartsPerCuddleBubble: number;
  heartsPerSnack: number;
  passiveHeartsPerMin: number;
}

export function computeCareStats(
  upgrades: Record<string, number> | null | undefined,
): CareStats {
  const softPaws = getCareUpgradeLevel(upgrades, 'soft_paws');
  const blanket = getCareUpgradeLevel(upgrades, 'cozy_blanket');
  const snackJoy = getCareUpgradeLevel(upgrades, 'snack_crumb_joy');
  const lullaby = getCareUpgradeLevel(upgrades, 'lullaby_box');
  const snuggle = getCareUpgradeLevel(upgrades, 'snuggle_pile');

  const multiplier = 1 + 0.25 * snuggle;
  return {
    multiplier,
    heartsPerTap: Math.max(1, Math.round((1 + softPaws) * multiplier)),
    heartsPerCuddleBubble: Math.max(1, Math.round((1 + softPaws + 5 + 5 * blanket) * multiplier)),
    heartsPerSnack: Math.max(1, Math.round((15 + 15 * snackJoy) * multiplier)),
    passiveHeartsPerMin: Math.round(2 * lullaby * multiplier),
  };
}

export function computeAwayHearts(params: {
  upgrades: Record<string, number> | null | undefined;
  lastCollectedAt: string | null | undefined;
  nowMs?: number;
}): number {
  const stats = computeCareStats(params.upgrades);
  if (stats.passiveHeartsPerMin <= 0 || !params.lastCollectedAt) return 0;
  const lastMs = Date.parse(params.lastCollectedAt);
  if (!Number.isFinite(lastMs)) return 0;
  const nowMs = params.nowMs ?? Date.now();
  const elapsedMin = Math.max(0, Math.min(720, (nowMs - lastMs) / 60_000));
  return Math.floor(elapsedMin * stats.passiveHeartsPerMin);
}

export function computeCareUpgradePurchase(params: {
  heartsCount: number;
  upgrades: Record<string, number> | null | undefined;
  upgradeId: CareUpgradeId;
}): {
  nextHeartsCount: number;
  nextUpgrades: Record<string, number>;
  upgrade: CareUpgradeItem;
  newLevel: number;
  cost: number;
} {
  const upgrade = CARE_UPGRADES.find((u) => u.id === params.upgradeId);
  if (!upgrade) throw new Error('Upgrade not found.');
  const currentLevel = getCareUpgradeLevel(params.upgrades, upgrade.id);
  if (currentLevel >= upgrade.maxLevel) {
    throw new Error(`${upgrade.label} is already at max level.`);
  }
  const cost = getCareUpgradeCost(upgrade.id, currentLevel);
  if (params.heartsCount < cost) {
    throw new Error(
      `Need ${formatHeartCount(cost)} hearts for ${upgrade.label} (${formatHeartCount(params.heartsCount)} available).`,
    );
  }
  const newLevel = currentLevel + 1;
  return {
    nextHeartsCount: params.heartsCount - cost,
    nextUpgrades: {
      ...(params.upgrades ?? {}),
      [upgrade.id]: newLevel,
    },
    upgrade,
    newLevel,
    cost,
  };
}

export function formatHeartCount(n: number): string {
  const safe = Math.max(0, Math.floor(n));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (safe >= 10_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(safe);
}

// ---------------------------------------------------------------------------
// Phase B2+: Multi-Level 3-Bar Tummy Meter (0/3→3/3) & Daily Treat Basket (+10)
// ---------------------------------------------------------------------------

export const DAILY_TREAT_BASKET_AMOUNT = 10;
export const MAX_TUMMY_LEVEL = 3;
export const TUMMY_DECAY_HOURS = 6;
export const KID_WELL_FED_HOURS = MAX_TUMMY_LEVEL * TUMMY_DECAY_HOURS;

export type TummyEntry = string | { level: number; at: string };

export interface KidTummyInfo {
  level: 0 | 1 | 2 | 3;
  maxLevel: 3;
  label: 'Hungry' | 'Peckish' | 'Happy' | 'Full';
  hoursUntilNextDrop: number;
  isFull: boolean;
}

export function buildDailyTreatsClaimKey(localDate: string): string {
  return `daily_treats:${localDate}`;
}

export function getKidTummyInfo(
  kidFedAt: Record<string, TummyEntry> | null | undefined,
  id: PlushieId,
  nowMs = Date.now(),
): KidTummyInfo {
  const raw = kidFedAt?.[id];
  if (!raw) {
    return { level: 0, maxLevel: 3, label: 'Hungry', hoursUntilNextDrop: 0, isFull: false };
  }

  let storedLevel = MAX_TUMMY_LEVEL;
  let atIso = '';
  if (typeof raw === 'string') {
    // Legacy ISO timestamp entries are treated as a full 3/3 meal decaying over time
    storedLevel = MAX_TUMMY_LEVEL;
    atIso = raw;
  } else if (typeof raw === 'object' && raw !== null) {
    storedLevel = Math.max(1, Math.min(MAX_TUMMY_LEVEL, Math.floor(raw.level || 0)));
    atIso = raw.at;
  }

  const fedMs = Date.parse(atIso);
  if (!Number.isFinite(fedMs)) {
    return { level: 0, maxLevel: 3, label: 'Hungry', hoursUntilNextDrop: 0, isFull: false };
  }

  const decayMs = TUMMY_DECAY_HOURS * 3_600_000;
  const elapsedMs = Math.max(0, nowMs - fedMs);
  const barsLost = Math.floor(elapsedMs / decayMs);
  const level = Math.max(0, storedLevel - barsLost) as 0 | 1 | 2 | 3;

  if (level === 0) {
    return { level: 0, maxLevel: 3, label: 'Hungry', hoursUntilNextDrop: 0, isFull: false };
  }

  const msIntoCurrentSlice = elapsedMs - barsLost * decayMs;
  const hoursUntilNextDrop = Math.max(1, Math.ceil((decayMs - msIntoCurrentSlice) / 3_600_000));
  const label = level === 3 ? 'Full' : level === 2 ? 'Happy' : 'Peckish';

  return {
    level,
    maxLevel: 3,
    label,
    hoursUntilNextDrop,
    isFull: level === MAX_TUMMY_LEVEL,
  };
}

export function getTotalTummyBars(
  kidFedAt: Record<string, TummyEntry> | null | undefined,
  nowMs = Date.now(),
): { current: number; max: number } {
  let current = 0;
  for (const kid of PLUSHIE_ROSTER) {
    current += getKidTummyInfo(kidFedAt, kid.id, nowMs).level;
  }
  return { current, max: PLUSHIE_ROSTER.length * MAX_TUMMY_LEVEL };
}

export function isKidWellFed(
  kidFedAt: Record<string, TummyEntry> | null | undefined,
  id: PlushieId,
  nowMs = Date.now(),
): boolean {
  return getKidTummyInfo(kidFedAt, id, nowMs).isFull;
}

export function getWellFedHoursLeft(
  kidFedAt: Record<string, TummyEntry> | null | undefined,
  id: PlushieId,
  nowMs = Date.now(),
): number {
  const info = getKidTummyInfo(kidFedAt, id, nowMs);
  if (info.level === 0) return 0;
  return (info.level - 1) * TUMMY_DECAY_HOURS + info.hoursUntilNextDrop;
}

/**
 * Returns all kids below 3/3 fullness, sorted hungriest-first (0 -> 1 -> 2)
 * so partial feeds always prioritize the hungriest plushies first.
 */
export function getHungryPlushies(
  kidFedAt: Record<string, TummyEntry> | null | undefined,
  nowMs = Date.now(),
): PlushieId[] {
  return PLUSHIE_ROSTER.map((p) => ({
    id: p.id,
    level: getKidTummyInfo(kidFedAt, p.id, nowMs).level,
  }))
    .filter((item) => item.level < MAX_TUMMY_LEVEL)
    .sort((a, b) => a.level - b.level)
    .map((item) => item.id);
}

export function countWellFedPlushies(
  kidFedAt: Record<string, TummyEntry> | null | undefined,
  nowMs = Date.now(),
): number {
  return PLUSHIE_ROSTER.length - getHungryPlushies(kidFedAt, nowMs).length;
}

export interface FeedPlan {
  kidsToFeed: PlushieId[];
  cookiesNeeded: number;
  hungryCount: number;
  allAlreadyFed: boolean;
}

export function computeFeedPlan(params: {
  foodCount: number;
  kidFedAt: Record<string, TummyEntry> | null | undefined;
  targetKidId?: PlushieId;
  nowMs?: number;
}): FeedPlan {
  const hungry = getHungryPlushies(params.kidFedAt, params.nowMs);
  if (params.targetKidId) {
    const info = getKidTummyInfo(params.kidFedAt, params.targetKidId, params.nowMs);
    if (info.isFull) {
      return {
        kidsToFeed: [],
        cookiesNeeded: 0,
        hungryCount: hungry.length,
        allAlreadyFed: true,
      };
    }
    return {
      kidsToFeed: [params.targetKidId],
      cookiesNeeded: 1,
      hungryCount: hungry.length,
      allAlreadyFed: false,
    };
  }
  if (hungry.length === 0) {
    return {
      kidsToFeed: [],
      cookiesNeeded: 0,
      hungryCount: 0,
      allAlreadyFed: true,
    };
  }
  const count = Math.min(hungry.length, Math.max(0, Math.floor(params.foodCount)));
  return {
    kidsToFeed: hungry.slice(0, count),
    cookiesNeeded: count,
    hungryCount: hungry.length,
    allAlreadyFed: false,
  };
}

export const WATCH_PICK_KEY = '_watch_pick';

export interface WatchPickMeta {
  id: string;
  date: string;
  by: string;
}

export function encodeWatchPickMeta(meta: WatchPickMeta): string {
  return JSON.stringify({
    id: meta.id.trim().slice(0, 64),
    date: meta.date.trim().slice(0, 10),
    by: meta.by.trim().slice(0, 64),
  });
}

export function parseWatchPickMeta(
  plushieOutfits: Record<string, string> | null | undefined,
): WatchPickMeta | null {
  const raw = plushieOutfits?.[WATCH_PICK_KEY];
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WatchPickMeta>;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.id.trim() &&
      typeof parsed.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim()) &&
      typeof parsed.by === 'string' &&
      parsed.by.trim()
    ) {
      return {
        id: parsed.id.trim(),
        date: parsed.date.trim(),
        by: parsed.by.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export const ROOM_SPOTS_KEY = '_room_spots';
export const ROOM_LOG_KEY = '_room_log';
export const ROOM_SPOT_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface SyncedRoomSpot {
  x: number;
  y: number;
  zone: string;
  by: string;
  at: string;
}

export interface RoomActivityEntry {
  actor: string;
  text: string;
  at: string;
}

export function encodeSyncedRoomSpots(
  spots: Partial<Record<PlushieId, SyncedRoomSpot>>,
): string {
  const validIds = new Set(PLUSHIE_ROSTER.map((k) => k.id));
  const clean: Record<string, SyncedRoomSpot> = {};
  for (const [key, spot] of Object.entries(spots)) {
    if (!validIds.has(key as PlushieId) || !spot) continue;
    clean[key] = {
      x: Math.round(Math.max(8, Math.min(92, spot.x)) * 10) / 10,
      y: Math.round(Math.max(38, Math.min(93, spot.y)) * 10) / 10,
      zone: String(spot.zone || 'floor').slice(0, 24),
      by: String(spot.by || '').slice(0, 64),
      at: String(spot.at || new Date().toISOString()),
    };
  }
  return JSON.stringify(clean);
}

export function parseSyncedRoomSpots(
  plushieOutfits: Record<string, string> | null | undefined,
  nowMs: number = Date.now(),
): Partial<Record<PlushieId, SyncedRoomSpot>> {
  const raw = plushieOutfits?.[ROOM_SPOTS_KEY];
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, Partial<SyncedRoomSpot>>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const validIds = new Set(PLUSHIE_ROSTER.map((k) => k.id));
    const result: Partial<Record<PlushieId, SyncedRoomSpot>> = {};
    for (const [key, item] of Object.entries(parsed)) {
      if (!validIds.has(key as PlushieId) || !item || typeof item !== 'object') continue;
      if (typeof item.x !== 'number' || typeof item.y !== 'number' || typeof item.at !== 'string') {
        continue;
      }
      const atMs = Date.parse(item.at);
      if (!Number.isFinite(atMs) || nowMs - atMs > ROOM_SPOT_TTL_MS) continue;
      result[key as PlushieId] = {
        x: Math.max(8, Math.min(92, item.x)),
        y: Math.max(38, Math.min(93, item.y)),
        zone: typeof item.zone === 'string' ? item.zone.slice(0, 24) : 'floor',
        by: typeof item.by === 'string' ? item.by.slice(0, 64) : '',
        at: item.at,
      };
    }
    return result;
  } catch {
    return {};
  }
}

export function parseRoomActivityLog(
  plushieOutfits: Record<string, string> | null | undefined,
): RoomActivityEntry[] {
  const raw = plushieOutfits?.[ROOM_LOG_KEY];
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RoomActivityEntry =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.actor === 'string' &&
              typeof item.text === 'string' &&
              typeof item.at === 'string',
          ),
      )
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function appendRoomActivityLog(
  existing: RoomActivityEntry[],
  entry: RoomActivityEntry,
  maxEntries = 6,
): RoomActivityEntry[] {
  const clean: RoomActivityEntry = {
    actor: entry.actor.trim().slice(0, 32) || 'Someone',
    text: entry.text.trim().slice(0, 120),
    at: entry.at || new Date().toISOString(),
  };
  return [clean, ...existing].slice(0, Math.max(1, maxEntries));
}

export function formatRoomLogAge(iso: string, nowMs: number = Date.now()): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const diffMin = Math.floor((nowMs - ms) / 60_000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'yesterday';
  return `${diffDays}d ago`;
}

export const OPENED_CAPSULES_KEY = '_opened_capsules';
const MAX_OPENED_CAPSULES = 100;

export function parseOpenedCapsuleIds(
  plushieOutfits: Record<string, string> | null | undefined,
): string[] {
  const raw = plushieOutfits?.[OPENED_CAPSULES_KEY];
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out.slice(-MAX_OPENED_CAPSULES);
  } catch {
    return [];
  }
}

export function withOpenedCapsuleId(
  plushieOutfits: Record<string, string> | null | undefined,
  capsuleId: string,
): Record<string, string> {
  const base: Record<string, string> = { ...(plushieOutfits ?? {}) };
  const cleanId = capsuleId.trim();
  if (!cleanId) return base;
  const existing = parseOpenedCapsuleIds(base);
  const next = existing.includes(cleanId)
    ? existing
    : [...existing, cleanId].slice(-MAX_OPENED_CAPSULES);
  base[OPENED_CAPSULES_KEY] = JSON.stringify(next);
  return base;
}

export const RUB_DISTANCE_PX = 64;
export const RUB_COOLDOWN_MS = 500;
export const RUB_MAX_TICKS_PER_GESTURE = 5;
export const RUB_ROLLING_WINDOW_MS = 60_000;
export const RUB_MAX_TICKS_PER_MINUTE = 12;
export const TAP_COOLDOWN_MS = 220;

export function computeRubHeartsPerTick(heartsPerTap: number): number {
  return Math.max(1, Math.round(Math.max(1, heartsPerTap) * 0.25));
}
