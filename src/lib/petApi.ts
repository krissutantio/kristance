import {
  buildBothBonusClaimKey,
  buildClipClaimKey,
  buildOotdClaimKey,
  computeClipReward,
  computeOotdReward,
  getOutfitInfo,
  pickNextLockedOutfit,
  type PlushieId,
} from './petLogic';
import { supabase, type PetStateRow } from './supabase';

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
 * the same hour's clip or day's OOTD can never farm extra snacks or outfits!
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

export async function awardClipPosted(
  coupleId: string,
  userId: string,
  localDate: string,
  hourSlot: number,
): Promise<{ message: string; state: PetStateRow }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const current = await ensurePetState(coupleId);
  const clipClaim = await tryInsertRewardClaim(
    coupleId,
    buildClipClaimKey(userId, localDate, hourSlot),
  );

  const { data: dayClips } = await supabase
    .from('clips')
    .select('user_id')
    .eq('couple_id', coupleId)
    .eq('local_date', localDate);

  const uniquePosters = new Set((dayClips ?? []).map((r: { user_id: string }) => r.user_id));
  const bothPostedToday = uniquePosters.size >= 2;

  let canClaimBothBonus = false;
  if (bothPostedToday && current.last_bonus_date !== localDate) {
    const bonusClaim = await tryInsertRewardClaim(coupleId, buildBothBonusClaimKey(localDate));
    canClaimBothBonus = bonusClaim === 'claimed';
  }

  // If this exact hour was already claimed (e.g. deleted & reposted), don't grant base snacks/outfit again
  if (clipClaim === 'duplicate') {
    if (!canClaimBothBonus) {
      return {
        message: 'Clip saved! (Snacks already claimed for this hour)',
        state: current,
      };
    }

    const nextUnlocked = [...new Set(['none', ...(current.unlocked_outfits ?? ['none'])])];
    const bonusOutfit = pickNextLockedOutfit(nextUnlocked);
    if (bonusOutfit) nextUnlocked.push(bonusOutfit);

    const nowIso = new Date().toISOString();
    const { data: bonusUpdated, error: bonusErr } = await supabase
      .from('pet_state')
      .update({
        food_count: current.food_count + 4,
        unlocked_outfits: nextUnlocked,
        last_bonus_date: localDate,
        last_activity_at: nowIso,
        updated_at: nowIso,
      })
      .eq('couple_id', coupleId)
      .select('*')
      .single();
    if (bonusErr) throw bonusErr;

    const bonusMsg = bonusOutfit
      ? `Both posted today! +4 bonus snacks & unlocked ${getOutfitInfo(bonusOutfit).label}!`
      : 'Both posted today! +4 bonus snacks!';
    return { message: bonusMsg, state: bonusUpdated as PetStateRow };
  }

  const reward = computeClipReward({
    foodCount: current.food_count,
    clipRewardCount: current.clip_reward_count,
    unlockedOutfits: current.unlocked_outfits ?? ['none'],
    bothPostedToday: canClaimBothBonus,
    lastBonusDate: current.last_bonus_date,
    localDate,
  });

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from('pet_state')
    .update({
      food_count: reward.nextFoodCount,
      clip_reward_count: reward.nextClipRewardCount,
      unlocked_outfits: reward.nextUnlockedOutfits,
      last_bonus_date: reward.nextLastBonusDate,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;

  let message = `Earned +${reward.foodEarned} snacks for the plushie crew!`;
  if (reward.gotBothBonus) {
    message = `Both posted today! +${reward.foodEarned} bonus snacks!`;
  }
  if (reward.unlockedOutfitIds.length > 0) {
    const label = getOutfitInfo(reward.unlockedOutfitIds[0]).label;
    message = `${message} Unlocked ${label}!`;
  }

  return { message, state: updated as PetStateRow };
}

export async function awardOotdPosted(
  coupleId: string,
  userId: string,
  localDate: string,
): Promise<{ message: string; state: PetStateRow }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const current = await ensurePetState(coupleId);
  const claim = await tryInsertRewardClaim(coupleId, buildOotdClaimKey(userId, localDate));

  if (claim === 'duplicate') {
    return {
      message: 'Outfit updated! (Daily OOTD reward already claimed)',
      state: current,
    };
  }

  const reward = computeOotdReward({
    foodCount: current.food_count,
    unlockedOutfits: current.unlocked_outfits ?? ['none'],
  });

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from('pet_state')
    .update({
      food_count: reward.nextFoodCount,
      unlocked_outfits: reward.nextUnlockedOutfits,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;

  const message = reward.unlockedOutfitId
    ? `OOTD reward! +1 snack & unlocked ${getOutfitInfo(reward.unlockedOutfitId).label}!`
    : 'OOTD reward! +1 snack for the plushie crew!';

  return { message, state: updated as PetStateRow };
}

export async function feedPetCrew(
  coupleId: string,
  current: PetStateRow,
): Promise<PetStateRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (current.food_count <= 0) {
    throw new Error('No snacks left right now — post a clip or OOTD to earn more!');
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('pet_state')
    .update({
      food_count: Math.max(0, current.food_count - 1),
      total_fed: current.total_fed + 1,
      last_fed_at: nowIso,
      last_activity_at: nowIso,
      updated_at: nowIso,
    })
    .eq('couple_id', coupleId)
    .select('*')
    .single();

  if (error) throw error;
  return data as PetStateRow;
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
