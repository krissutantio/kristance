/**
 * Pure virtual pet crew logic for Kristance Step 5.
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

export interface PetOutfit {
  id: string;
  label: string;
  icon: string;
}

export const PET_OUTFITS: PetOutfit[] = [
  { id: 'none', label: 'Au Naturel', icon: '✨' },
  { id: 'bow_tie', label: 'Rosy Bow Tie', icon: '🎀' },
  { id: 'beanie', label: 'Knit Beanie', icon: '🧶' },
  { id: 'sunglasses', label: 'Cool Shades', icon: '🕶️' },
  { id: 'flower_crown', label: 'Flower Crown', icon: '🌼' },
  { id: 'scarf', label: 'Cozy Scarf', icon: '🧣' },
  { id: 'party_hat', label: 'Party Hat', icon: '🥳' },
  { id: 'chef_hat', label: 'Tiny Chef Hat', icon: '👨‍🍳' },
  { id: 'beret', label: 'French Beret', icon: '🎨' },
  { id: 'crown', label: 'Gold Crown', icon: '👑' },
  { id: 'headphones', label: 'Headphones', icon: '🎧' },
  { id: 'bucket_hat', label: 'Bucket Hat', icon: '👒' },
];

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

export function pickNextLockedOutfit(unlockedOutfits: string[]): string | null {
  const set = new Set(unlockedOutfits);
  for (const outfit of PET_OUTFITS) {
    if (!set.has(outfit.id)) return outfit.id;
  }
  return null;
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
  let foodEarned = 2;
  const nextClipRewardCount = params.clipRewardCount + 1;
  const nextUnlockedOutfits = [...new Set(['none', ...params.unlockedOutfits])];
  const unlockedOutfitIds: string[] = [];

  // Unlock a welcome outfit on the very first clip AND every 3rd clip thereafter
  if (nextClipRewardCount === 1 || nextClipRewardCount % 3 === 0) {
    const nextOutfit = pickNextLockedOutfit(nextUnlockedOutfits);
    if (nextOutfit) {
      nextUnlockedOutfits.push(nextOutfit);
      unlockedOutfitIds.push(nextOutfit);
    }
  }

  let gotBothBonus = false;
  let nextLastBonusDate = params.lastBonusDate;
  if (params.bothPostedToday && params.lastBonusDate !== params.localDate) {
    gotBothBonus = true;
    foodEarned += 4;
    nextLastBonusDate = params.localDate;
    const bonusOutfit = pickNextLockedOutfit(nextUnlockedOutfits);
    if (bonusOutfit) {
      nextUnlockedOutfits.push(bonusOutfit);
      unlockedOutfitIds.push(bonusOutfit);
    }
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
  nextUnlockedOutfits: string[];
  foodEarned: number;
  unlockedOutfitId: string | null;
}

export function computeOotdReward(params: {
  foodCount: number;
  unlockedOutfits: string[];
}): OotdRewardResult {
  const nextUnlockedOutfits = [...new Set(['none', ...params.unlockedOutfits])];
  const unlockedOutfitId = pickNextLockedOutfit(nextUnlockedOutfits);
  if (unlockedOutfitId) {
    nextUnlockedOutfits.push(unlockedOutfitId);
  }
  return {
    nextFoodCount: params.foodCount + 1,
    nextUnlockedOutfits,
    foodEarned: 1,
    unlockedOutfitId,
  };
}
