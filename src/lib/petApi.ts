import { evictMemoryByPath } from './clipsApi';
import { encryptBytes } from './crypto';
import { buildDailyQuestionClaimKey } from './dailyQuestion';
import { compressImageToJpeg } from './imageCompress';
import { deleteCachedMedia, putCachedMedia } from './mediaCache';
import { notifyPartnerActivity } from './pushApi';
import {
  DAILY_TREAT_BASKET_AMOUNT,
  MAX_TUMMY_LEVEL,
  ROOM_LOG_KEY,
  ROOM_SPOTS_KEY,
  SHELF_POLAROID_KEY,
  WATCH_PICK_KEY,
  appendRoomActivityLog,
  applyDailyTaskEvent,
  buildBothBonusClaimKey,
  buildClipClaimKey,
  buildDailyTreatsClaimKey,
  buildOotdClaimKey,
  buildShelfPolaroidStoragePath,
  checkMilestoneUnlocks,
  computeCareStats,
  computeCareUpgradePurchase,
  computeClipReward,
  computeDecorPurchase,
  computeFeedPlan,
  computeOotdReward,
  computeShopPurchase,
  computeThemePurchase,
  encodeShelfPolaroidMeta,
  encodeSyncedRoomSpots,
  encodeWatchPickMeta,
  getKidTummyInfo,
  getOutfitInfo,
  getPlushieInfo,
  parseRoomActivityLog,
  parseShelfPolaroidMeta,
  parseSyncedRoomSpots,
  toggleActiveDecor,
  withOpenedCapsuleId,
  type CareUpgradeId,
  type CareUpgradeItem,
  type PetOutfit,
  type PlushieId,
  type RoomDecorItem,
  type RoomTheme,
  type RoomThemeId,
  type ShelfPolaroidMeta,
  type SyncedRoomSpot,
  type WatchPickMeta,
} from './petLogic';
import { MEDIA_BUCKET, supabase, type KidFedEntry, type PetStateRow } from './supabase';
import { getCoupleSharedDate, getCoupleSharedDayUtcBounds } from './timeline';

export type CoupleTimezones = [string | null | undefined, string | null | undefined];

export async function ensurePetState(coupleId: string): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data: existing, error: selErr } = await supabase
    .from('pet_state')
    .select('*')
    .eq('couple_id', coupleId)
    .maybeSingle();

  if (selErr) throw selErr;
  if (existing) return existing as PetStateRow;

  const { data: created, error: upErr } = await supabase
    .from('pet_state')
    .upsert(
      {
        couple_id: coupleId,
        featured_plushie: 'rogers',
        equipped_outfit: 'none',
        plushie_outfits: {},
        unlocked_outfits: ['none'],
        food_count: 3,
      },
      { onConflict: 'couple_id' },
    )
    .select('*')
    .single();

  if (upErr) throw upErr;
  return created as PetStateRow;
}

/**
 * Inserts a permanent reward claim key into public.pet_reward_claims.
 * Returns 'duplicate' on Postgres unique violation (23505) so deleting & reposting
 * the same hour's clip or day's OOTD can never farm extra snacks, tasks, or outfits!
 */
async function tryInsertRewardClaim(
  coupleId: string,
  claimKey: string,
): Promise<'claimed' | 'duplicate'> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase.from('pet_reward_claims').insert({
    couple_id: coupleId,
    claim_key: claimKey,
  });

  if (!error) return 'claimed';
  if (error.code === '23505') return 'duplicate';
  throw error;
}

function formatUnlockSuffix(ids: string[]): string {
  if (ids.length === 0) return '';
  const labels = ids.map((id) => getOutfitInfo(id).label).join(', ');
  return ` Unlocked ${labels}!`;
}

export async function awardClipPosted(
  coupleId: string,
  userId: string,
  partnerIds: string[],
  localDate: string,
  hourSlot: number,
  coupleTzs?: CoupleTimezones,
): Promise<{ message: string; state: PetStateRow }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const current = await ensurePetState(coupleId);
  const sharedDate = getCoupleSharedDate(coupleTzs?.[0], coupleTzs?.[1]);
  const { startIso, endIso } = getCoupleSharedDayUtcBounds(
    sharedDate,
    coupleTzs?.[0],
    coupleTzs?.[1],
  );
  const clipClaim = await tryInsertRewardClaim(
    coupleId,
    buildClipClaimKey(userId, localDate, hourSlot),
  );

  // Use canonical shared UTC day window so 12h-apart partners both count toward the bonus
  const { data: dayClips } = await supabase
    .from('clips')
    .select('user_id')
    .eq('couple_id', coupleId)
    .gte('recorded_at', startIso)
    .lt('recorded_at', endIso);

  const uniquePosters = new Set((dayClips ?? []).map((r: { user_id: string }) => r.user_id));
  const bothPostedToday = uniquePosters.size >= 2;

  let canClaimBothBonus = false;
  if (bothPostedToday && current.last_bonus_date !== sharedDate) {
    const bonusClaim = await tryInsertRewardClaim(coupleId, buildBothBonusClaimKey(sharedDate));
    canClaimBothBonus = bonusClaim === 'claimed';
  }

  // If this exact hour was already claimed (e.g. deleted & reposted), don't grant base snacks/tasks again
  if (clipClaim === 'duplicate') {
    if (!canClaimBothBonus) {
      return {
        message: 'Clip saved! (Snacks already claimed for this hour)',
        state: current,
      };
    }

    const nowIso = new Date().toISOString();
    const { data: bonusUpdated, error: bonusErr } = await supabase
      .from('pet_state')
      .update({
        food_count: current.food_count + 5,
        last_bonus_date: sharedDate,
        last_activity_at: nowIso,
        updated_at: nowIso,
      })
      .eq('couple_id', coupleId)
      .select('*')
      .single();
    if (bonusErr) throw bonusErr;

    return {
      message: 'Both posted today! +5 bonus snacks!',
      state: bonusUpdated as PetStateRow,
    };
  }

  const reward = computeClipReward({
    foodCount: current.food_count,
    clipRewardCount: current.clip_reward_count,
    unlockedOutfits: current.unlocked_outfits ?? ['none'],
    bothPostedToday: canClaimBothBonus,
    lastBonusDate: current.last_bonus_date,
    localDate: sharedDate,
  });

  const taskRes = applyDailyTaskEvent({
    dailyTasks: current.daily_tasks,
    localDate: sharedDate,
    userId,
    partnerIds,
    taskType: 'clip',
    streakDays: current.streak_days ?? 0,
    bestStreakDays: current.best_streak_days ?? 0,
    lastStreakDate: current.last_streak_date ?? null,
    unlockedOutfits: reward.nextUnlockedOutfits,
  });

  const mergedUnlocked = [...new Set([...reward.nextUnlockedOutfits, ...taskRes.newlyUnlockedIds])];
  const allNewUnlocks = [...new Set([...reward.unlockedOutfitIds, ...taskRes.newlyUnlockedIds])];

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from('pet_state')
    .update({
      food_count: reward.nextFoodCount,
      clip_reward_count: reward.nextClipRewardCount,
      unlocked_outfits: mergedUnlocked,
      last_bonus_date: reward.nextLastBonusDate,
      daily_tasks: taskRes.nextDailyTasks,
      streak_days: taskRes.nextStreakDays,
      best_streak_days: taskRes.nextBestStreak,
      last_streak_date: taskRes.nextLastStreakDate,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;

  let message = reward.gotBothBonus
    ? `Both posted today! +${reward.foodEarned} snacks! (${taskRes.userTaskCount}/5 daily)`
    : `+${reward.foodEarned} snacks! (${taskRes.userTaskCount}/5 daily)`;

  if (taskRes.streakIncremented) {
    message = `${taskRes.nextStreakDays}-day streak! ${message}`;
  }
  message += formatUnlockSuffix(allNewUnlocks);

  return { message, state: updated as PetStateRow };
}

export async function awardOotdPosted(
  coupleId: string,
  userId: string,
  partnerIds: string[],
  _localDate: string,
  coupleTzs?: CoupleTimezones,
): Promise<{ message: string; state: PetStateRow }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const current = await ensurePetState(coupleId);
  const sharedDate = getCoupleSharedDate(coupleTzs?.[0], coupleTzs?.[1]);
  const claim = await tryInsertRewardClaim(coupleId, buildOotdClaimKey(userId, sharedDate));

  if (claim === 'duplicate') {
    return {
      message: 'Outfit updated! (Daily OOTD reward already claimed)',
      state: current,
    };
  }

  const reward = computeOotdReward({
    foodCount: current.food_count,
  });

  const taskRes = applyDailyTaskEvent({
    dailyTasks: current.daily_tasks,
    localDate: sharedDate,
    userId,
    partnerIds,
    taskType: 'ootd',
    streakDays: current.streak_days ?? 0,
    bestStreakDays: current.best_streak_days ?? 0,
    lastStreakDate: current.last_streak_date ?? null,
    unlockedOutfits: current.unlocked_outfits ?? ['none'],
  });

  const mergedUnlocked = [
    ...new Set(['none', ...(current.unlocked_outfits ?? ['none']), ...taskRes.newlyUnlockedIds]),
  ];

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from('pet_state')
    .update({
      food_count: reward.nextFoodCount,
      unlocked_outfits: mergedUnlocked,
      daily_tasks: taskRes.nextDailyTasks,
      streak_days: taskRes.nextStreakDays,
      best_streak_days: taskRes.nextBestStreak,
      last_streak_date: taskRes.nextLastStreakDate,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;

  let message = `OOTD reward! +${reward.foodEarned} snacks! (${taskRes.userTaskCount}/5 daily)`;
  if (taskRes.streakIncremented) {
    message = `${taskRes.nextStreakDays}-day streak! ${message}`;
  }
  message += formatUnlockSuffix(taskRes.newlyUnlockedIds);

  return { message, state: updated as PetStateRow };
}

export async function feedPetCrew(
  coupleId: string,
  userId: string,
  partnerIds: string[],
  _localDate: string,
  current: PetStateRow,
  pendingPets = 0,
  pendingHearts = 0,
  targetKidId?: PlushieId,
  coupleTzs?: CoupleTimezones,
): Promise<{ state: PetStateRow; message: string | null; heartsEarned: number; fedCount: number }> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const sharedDate = getCoupleSharedDate(coupleTzs?.[0], coupleTzs?.[1]);

  const plan = computeFeedPlan({
    foodCount: current.food_count,
    kidFedAt: current.kid_fed_at,
    targetKidId,
  });

  if (plan.allAlreadyFed) {
    throw new Error('All 10 kids are already well fed!');
  }
  if (plan.cookiesNeeded <= 0 || current.food_count < plan.cookiesNeeded) {
    throw new Error(
      'No snacks left right now — claim your Daily Treat Basket or post a clip/OOTD!',
    );
  }

  const fedCount = plan.kidsToFeed.length;
  const nextTotalFed = current.total_fed + fedCount;
  const milestoneUnlocks = checkMilestoneUnlocks({
    clipRewardCount: current.clip_reward_count,
    totalFed: nextTotalFed,
    unlockedOutfits: current.unlocked_outfits ?? ['none'],
  });

  const baseUnlocked = [
    ...new Set(['none', ...(current.unlocked_outfits ?? ['none']), ...milestoneUnlocks]),
  ];

  // Apply daily feed task credit (feeding 1 kid = +1/2, feeding 2+ kids = 2/2)
  const feedTaskCredits = Math.min(2, fedCount);
  let workingDailyTasks = current.daily_tasks;
  let workingStreakDays = current.streak_days ?? 0;
  let workingBestStreak = current.best_streak_days ?? 0;
  let workingLastStreakDate = current.last_streak_date ?? null;
  let streakIncremented = false;
  let workingUnlocked = [...baseUnlocked];
  const streakUnlocks: string[] = [];

  for (let i = 0; i < feedTaskCredits; i += 1) {
    const res = applyDailyTaskEvent({
      dailyTasks: workingDailyTasks,
      localDate: sharedDate,
      userId,
      partnerIds,
      taskType: 'feed',
      streakDays: workingStreakDays,
      bestStreakDays: workingBestStreak,
      lastStreakDate: workingLastStreakDate,
      unlockedOutfits: workingUnlocked,
    });
    workingDailyTasks = res.nextDailyTasks;
    workingStreakDays = res.nextStreakDays;
    workingBestStreak = res.nextBestStreak;
    workingLastStreakDate = res.nextLastStreakDate;
    if (res.streakIncremented) streakIncremented = true;
    for (const id of res.newlyUnlockedIds) {
      if (!workingUnlocked.includes(id)) workingUnlocked.push(id);
      if (!streakUnlocks.includes(id)) streakUnlocks.push(id);
    }
  }

  const allNewUnlocks = [...new Set([...milestoneUnlocks, ...streakUnlocks])];
  const heartsEarned = computeCareStats(current.care_upgrades).heartsPerSnack * fedCount;
  const safePendingPets = Math.max(0, Math.floor(pendingPets));
  const safePendingHearts = Math.max(0, Math.floor(pendingHearts));

  const nowIso = new Date().toISOString();
  const nextKidFedAt: Record<string, KidFedEntry> = { ...(current.kid_fed_at ?? {}) };
  for (const kidId of plan.kidsToFeed) {
    const prevLevel = getKidTummyInfo(current.kid_fed_at, kidId).level;
    nextKidFedAt[kidId] = {
      level: Math.min(MAX_TUMMY_LEVEL, prevLevel + 1),
      at: nowIso,
    };
  }

  const { data, error } = await supabase
    .from('pet_state')
    .update({
      food_count: Math.max(0, current.food_count - plan.cookiesNeeded),
      total_fed: nextTotalFed,
      kid_fed_at: nextKidFedAt,
      total_pets: (current.total_pets ?? 0) + safePendingPets,
      hearts_count: (current.hearts_count ?? 0) + safePendingHearts + heartsEarned,
      total_hearts_earned: (current.total_hearts_earned ?? 0) + safePendingHearts + heartsEarned,
      unlocked_outfits: workingUnlocked,
      daily_tasks: workingDailyTasks,
      streak_days: workingStreakDays,
      best_streak_days: workingBestStreak,
      last_streak_date: workingLastStreakDate,
      last_fed_at: nowIso,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;

  let message: string | null = null;
  if (streakIncremented) {
    message = `${workingStreakDays}-day couple streak!${formatUnlockSuffix(allNewUnlocks)}`;
  } else if (allNewUnlocks.length > 0) {
    message = `Crew milestone!${formatUnlockSuffix(allNewUnlocks)}`;
  }

  return { state: data as PetStateRow, message, heartsEarned, fedCount };
}

export async function claimDailyTreatBasket(
  coupleId: string,
  _localDate: string,
  current: PetStateRow,
  coupleTzs?: CoupleTimezones,
): Promise<{ claimed: boolean; state: PetStateRow; message: string }> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const sharedDate = getCoupleSharedDate(coupleTzs?.[0], coupleTzs?.[1]);

  const claim = await tryInsertRewardClaim(coupleId, buildDailyTreatsClaimKey(sharedDate));
  if (claim === 'duplicate') {
    if (current.last_treat_basket_date !== sharedDate) {
      await supabase
        .from('pet_state')
        .update({ last_treat_basket_date: sharedDate })
        .eq('couple_id', coupleId);
    }
    return {
      claimed: false,
      state: { ...current, last_treat_basket_date: sharedDate },
      message: 'Daily Treat Basket already claimed today!',
    };
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('pet_state')
    .update({
      food_count: current.food_count + DAILY_TREAT_BASKET_AMOUNT,
      last_treat_basket_date: sharedDate,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;

  return {
    claimed: true,
    state: data as PetStateRow,
    message: `Daily Treat Basket! +${DAILY_TREAT_BASKET_AMOUNT} cookies for the crew!`,
  };
}

export async function awardDailyQuestionBothAnswered(
  coupleId: string,
  questionDate: string,
): Promise<{ awarded: boolean; message: string | null; state: PetStateRow }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const current = await ensurePetState(coupleId);
  const claim = await tryInsertRewardClaim(coupleId, buildDailyQuestionClaimKey(questionDate));
  if (claim === 'duplicate') {
    return { awarded: false, message: null, state: current };
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from('pet_state')
    .update({
      food_count: current.food_count + 4,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;

  return {
    awarded: true,
    message: 'Both answered today’s question! +4 Cozy Snacks for the crew!',
    state: updated as PetStateRow,
  };
}

export async function buyPetOutfit(
  coupleId: string,
  outfitId: string,
  current: PetStateRow,
  pendingPets = 0,
  pendingHearts = 0,
): Promise<{ state: PetStateRow; outfit: PetOutfit }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const safePendingPets = Math.max(0, Math.floor(pendingPets));
  const safePendingHearts = Math.max(0, Math.floor(pendingHearts));
  const effectiveHearts = (current.hearts_count ?? 0) + safePendingHearts;

  const purchase = computeShopPurchase({
    foodCount: current.food_count,
    heartsCount: effectiveHearts,
    unlockedOutfits: current.unlocked_outfits ?? ['none'],
    outfitId,
  });

  const { data, error } = await supabase
    .from('pet_state')
    .update({
      food_count: purchase.nextFoodCount,
      hearts_count: purchase.nextHeartsCount,
      total_hearts_earned: (current.total_hearts_earned ?? 0) + safePendingHearts,
      total_pets: (current.total_pets ?? 0) + safePendingPets,
      unlocked_outfits: purchase.nextUnlockedOutfits,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;
  return { state: data as PetStateRow, outfit: purchase.outfit };
}

export async function updatePetLook(
  coupleId: string,
  patch: {
    featured_plushie?: PlushieId;
    equipped_outfit?: string;
    plushie_outfits?: Record<string, string>;
  },
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('pet_state')
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;
  return data as PetStateRow;
}

export async function buyRoomTheme(
  coupleId: string,
  themeId: string,
  current: PetStateRow,
  pendingPets = 0,
  pendingHearts = 0,
): Promise<{ state: PetStateRow; theme: RoomTheme }> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const safePendingPets = Math.max(0, Math.floor(pendingPets));
  const safePendingHearts = Math.max(0, Math.floor(pendingHearts));
  const effectiveHearts = (current.hearts_count ?? 0) + safePendingHearts;

  const purchase = computeThemePurchase({
    foodCount: current.food_count,
    heartsCount: effectiveHearts,
    unlockedThemes: current.unlocked_themes ?? ['linen_loft'],
    themeId,
  });

  const { data, error } = await supabase
    .from('pet_state')
    .update({
      food_count: purchase.nextFoodCount,
      hearts_count: purchase.nextHeartsCount,
      total_hearts_earned: (current.total_hearts_earned ?? 0) + safePendingHearts,
      total_pets: (current.total_pets ?? 0) + safePendingPets,
      unlocked_themes: purchase.nextUnlockedThemes,
      room_theme: purchase.theme.id,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;
  return { state: data as PetStateRow, theme: purchase.theme };
}

export async function selectRoomTheme(
  coupleId: string,
  themeId: RoomThemeId,
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('pet_state')
    .update({
      room_theme: themeId,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;
  return data as PetStateRow;
}

export async function buyRoomDecor(
  coupleId: string,
  decorId: string,
  current: PetStateRow,
  pendingPets = 0,
  pendingHearts = 0,
): Promise<{ state: PetStateRow; decor: RoomDecorItem }> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const safePendingPets = Math.max(0, Math.floor(pendingPets));
  const safePendingHearts = Math.max(0, Math.floor(pendingHearts));
  const effectiveHearts = (current.hearts_count ?? 0) + safePendingHearts;

  const purchase = computeDecorPurchase({
    foodCount: current.food_count,
    heartsCount: effectiveHearts,
    unlockedDecor: current.unlocked_decor ?? ['fairy_lights', 'cozy_rug'],
    decorId,
  });
  const nextActive = [
    ...new Set([...(current.room_decor ?? ['fairy_lights', 'cozy_rug']), purchase.decor.id]),
  ];

  const { data, error } = await supabase
    .from('pet_state')
    .update({
      food_count: purchase.nextFoodCount,
      hearts_count: purchase.nextHeartsCount,
      total_hearts_earned: (current.total_hearts_earned ?? 0) + safePendingHearts,
      total_pets: (current.total_pets ?? 0) + safePendingPets,
      unlocked_decor: purchase.nextUnlockedDecor,
      room_decor: nextActive,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;
  return { state: data as PetStateRow, decor: purchase.decor };
}

export async function toggleRoomDecorItem(
  coupleId: string,
  decorId: string,
  current: PetStateRow,
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const nextDecor = toggleActiveDecor(
    current.room_decor ?? ['fairy_lights', 'cozy_rug'],
    current.unlocked_decor ?? ['fairy_lights', 'cozy_rug'],
    decorId,
  );
  const { data, error } = await supabase
    .from('pet_state')
    .update({
      room_decor: nextDecor,
      updated_at: new Date().toISOString(),
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;
  return data as PetStateRow;
}

export async function recordPlushieCare(
  coupleId: string,
  petDelta: number,
  heartsDelta: number,
  current: PetStateRow,
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const safePetDelta = Math.max(0, Math.floor(petDelta));
  const safeHeartsDelta = Math.max(0, Math.floor(heartsDelta));
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('pet_state')
    .update({
      total_pets: (current.total_pets ?? 0) + safePetDelta,
      hearts_count: (current.hearts_count ?? 0) + safeHeartsDelta,
      total_hearts_earned: (current.total_hearts_earned ?? 0) + safeHeartsDelta,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;
  return data as PetStateRow;
}

export async function recordPlushiePets(
  coupleId: string,
  petDelta: number,
  current: PetStateRow,
): Promise<PetStateRow> {
  return recordPlushieCare(coupleId, Math.max(1, Math.floor(petDelta)), 0, current);
}

export async function buyCareUpgrade(
  coupleId: string,
  upgradeId: CareUpgradeId,
  current: PetStateRow,
  pendingPets = 0,
  pendingHearts = 0,
): Promise<{ state: PetStateRow; upgrade: CareUpgradeItem; newLevel: number; cost: number }> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const safePendingPets = Math.max(0, Math.floor(pendingPets));
  const safePendingHearts = Math.max(0, Math.floor(pendingHearts));
  const baseHearts = (current.hearts_count ?? 0) + safePendingHearts;

  const purchase = computeCareUpgradePurchase({
    heartsCount: baseHearts,
    upgrades: current.care_upgrades ?? {},
    upgradeId,
  });

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('pet_state')
    .update({
      hearts_count: purchase.nextHeartsCount,
      total_hearts_earned: (current.total_hearts_earned ?? 0) + safePendingHearts,
      total_pets: (current.total_pets ?? 0) + safePendingPets,
      care_upgrades: purchase.nextUpgrades,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;
  return {
    state: data as PetStateRow,
    upgrade: purchase.upgrade,
    newLevel: purchase.newLevel,
    cost: purchase.cost,
  };
}

export async function collectAwayHearts(
  coupleId: string,
  amount: number,
  current: PetStateRow,
  pendingPets = 0,
  pendingHearts = 0,
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const safeAmount = Math.max(0, Math.floor(amount));
  const safePendingPets = Math.max(0, Math.floor(pendingPets));
  const safePendingHearts = Math.max(0, Math.floor(pendingHearts));
  const totalAdd = safeAmount + safePendingHearts;
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from('pet_state')
    .update({
      hearts_count: (current.hearts_count ?? 0) + totalAdd,
      total_hearts_earned: (current.total_hearts_earned ?? 0) + totalAdd,
      total_pets: (current.total_pets ?? 0) + safePendingPets,
      last_hearts_collected_at: nowIso,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();
  if (error) throw error;
  return data as PetStateRow;
}


function toShelfBlobBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function cleanupShelfPhotoPath(path?: string | null): Promise<void> {
  if (!path) return;
  if (supabase) {
    try {
      await supabase.storage.from(MEDIA_BUCKET).remove([path]);
    } catch {
      // Best-effort cleanup
    }
  }
  evictMemoryByPath(path);
  await deleteCachedMedia(path);
}

/**
 * Compresses, encrypts (AES-GCM-256), and saves a custom Polaroid photo for the
 * Polaroid Shelf decor item, storing only the encrypted path/IV metadata inside
 * existing pet_state.plushie_outfits (zero SQL migrations).
 */
export async function uploadShelfPolaroidPhoto(params: {
  coupleId: string;
  file: File;
  aesKey: CryptoKey;
  current: PetStateRow;
}): Promise<{ state: PetStateRow; meta: ShelfPolaroidMeta }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const previous = parseShelfPolaroidMeta(params.current.plushie_outfits);
  const compressed = await compressImageToJpeg(params.file, 720);
  const rawBytes = new Uint8Array(await compressed.blob.arrayBuffer());
  const encrypted = await encryptBytes(params.aesKey, rawBytes);
  const storagePath = buildShelfPolaroidStoragePath(params.coupleId, crypto.randomUUID());
  const mime = compressed.blob.type || 'image/jpeg';

  const encryptedBlob = new Blob([toShelfBlobBuffer(encrypted.ciphertext)], {
    type: 'application/octet-stream',
  });
  const { error: uploadErr } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(storagePath, encryptedBlob, {
      contentType: 'application/octet-stream',
      upsert: false,
    });
  if (uploadErr) throw uploadErr;

  await putCachedMedia(storagePath, encrypted.ciphertext);

  const meta: ShelfPolaroidMeta = {
    v: 1,
    path: storagePath,
    iv: encrypted.iv,
    mime,
  };
  const nextOutfits: Record<string, string> = {
    ...(params.current.plushie_outfits ?? {}),
    [SHELF_POLAROID_KEY]: encodeShelfPolaroidMeta(meta),
  };

  const state = await updatePetLook(params.coupleId, {
    plushie_outfits: nextOutfits,
  });

  if (previous?.path && previous.path !== storagePath) {
    void cleanupShelfPhotoPath(previous.path);
  }

  return { state, meta };
}

export async function removeShelfPolaroidPhoto(params: {
  coupleId: string;
  current: PetStateRow;
}): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const previous = parseShelfPolaroidMeta(params.current.plushie_outfits);
  const nextOutfits: Record<string, string> = {
    ...(params.current.plushie_outfits ?? {}),
  };
  delete nextOutfits[SHELF_POLAROID_KEY];

  const state = await updatePetLook(params.coupleId, {
    plushie_outfits: nextOutfits,
  });

  if (previous?.path) {
    void cleanupShelfPhotoPath(previous.path);
  }

  return state;
}

/**
 * Syncs Watch Queue "Tonight's Pick" inside pet_state.plushie_outfits._watch_pick
 * (zero SQL migrations) so both partners see the exact same spun pick live.
 */
export async function saveWatchPickMeta(
  coupleId: string,
  meta: WatchPickMeta | null,
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const current = await ensurePetState(coupleId);
  const nextOutfits: Record<string, string> = { ...(current.plushie_outfits ?? {}) };
  if (meta) {
    nextOutfits[WATCH_PICK_KEY] = encodeWatchPickMeta(meta);
  } else {
    delete nextOutfits[WATCH_PICK_KEY];
  }
  const updated = await updatePetLook(coupleId, { plushie_outfits: nextOutfits });
  if (meta) {
    void notifyPartnerActivity('watch_pick');
  }
  return updated;
}

/**
 * Persists a dragged plushie's room spot & appends a rolling footprint line
 * inside pet_state.plushie_outfits (zero SQL migrations).
 */
export async function savePlushieRoomSpot(params: {
  coupleId: string;
  current: PetStateRow;
  plushieId: PlushieId;
  spot: SyncedRoomSpot;
  actorName: string;
  zoneLabel: string;
}): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const baseOutfits = params.current.plushie_outfits ?? {};
  const existingSpots = parseSyncedRoomSpots(baseOutfits);
  const nextSpots: Partial<Record<PlushieId, SyncedRoomSpot>> = {
    ...existingSpots,
    [params.plushieId]: params.spot,
  };
  const kidName = getPlushieInfo(params.plushieId).name;
  const nextLog = appendRoomActivityLog(parseRoomActivityLog(baseOutfits), {
    actor: params.actorName,
    text: `tucked ${kidName} on ${params.zoneLabel}`,
    at: params.spot.at,
  });
  const nextOutfits: Record<string, string> = {
    ...baseOutfits,
    [ROOM_SPOTS_KEY]: encodeSyncedRoomSpots(nextSpots),
    [ROOM_LOG_KEY]: JSON.stringify(nextLog),
  };
  return updatePetLook(params.coupleId, { plushie_outfits: nextOutfits });
}

/**
 * Syncs opened Open-When capsule IDs inside pet_state.plushie_outfits._opened_capsules
 * (zero SQL migrations, paired-couple RLS safe).
 */
export async function markCapsuleOpenedSynced(
  coupleId: string,
  capsuleId: string,
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const current = await ensurePetState(coupleId);
  const nextOutfits = withOpenedCapsuleId(current.plushie_outfits, capsuleId);
  return updatePetLook(coupleId, { plushie_outfits: nextOutfits });
}

export async function appendRoomLogEntry(params: {
  coupleId: string;
  current: PetStateRow;
  actorName: string;
  text: string;
}): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const baseOutfits = params.current.plushie_outfits ?? {};
  const nextLog = appendRoomActivityLog(parseRoomActivityLog(baseOutfits), {
    actor: params.actorName,
    text: params.text,
    at: new Date().toISOString(),
  });
  const nextOutfits: Record<string, string> = {
    ...baseOutfits,
    [ROOM_LOG_KEY]: JSON.stringify(nextLog),
  };
  return updatePetLook(params.coupleId, { plushie_outfits: nextOutfits });
}
