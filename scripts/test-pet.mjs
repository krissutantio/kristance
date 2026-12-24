import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PET_OUTFITS,
  PLUSHIE_ROSTER,
  computeClipReward,
  computeOotdReward,
  computePetMood,
} from '../src/lib/petLogic.ts';

test('PLUSHIE_ROSTER contains all 10 named stuffed animal kids including Bows', () => {
  const names = PLUSHIE_ROSTER.map((p) => p.name);
  assert.equal(names.length, 10);
  for (const expected of [
    'Rogers',
    'Ellie',
    'Chubs',
    'Snowy',
    'Miffy',
    'Ella',
    'Charles',
    'Pammy',
    'Lanabelle',
    'Bows',
  ]) {
    assert.ok(names.includes(expected), `Missing plushie: ${expected}`);
  }
});

test('computePetMood handles happy, gentle naps, and progressive suitcase packing', () => {
  const now = new Date('2026-12-24T12:00:00Z').getTime();

  const happy = computePetMood({
    lastActivityAt: '2026-12-24T10:00:00Z',
    nextVisitAt: null,
    nowMs: now,
  });
  assert.equal(happy.mood, 'happy');
  assert.equal(happy.packingStage, 0);

  const napping = computePetMood({
    lastActivityAt: '2026-12-22T00:00:00Z',
    nextVisitAt: null,
    nowMs: now,
  });
  assert.equal(napping.mood, 'napping');
  assert.equal(napping.packingStage, 0);

  const stage1 = computePetMood({
    lastActivityAt: '2026-12-24T11:00:00Z',
    nextVisitAt: '2027-01-04T12:00:00Z', // 11 days
    nowMs: now,
  });
  assert.equal(stage1.mood, 'packing');
  assert.equal(stage1.packingStage, 1);

  const stage2 = computePetMood({
    lastActivityAt: '2026-12-24T11:00:00Z',
    nextVisitAt: '2026-12-29T12:00:00Z', // 5 days
    nowMs: now,
  });
  assert.equal(stage2.packingStage, 2);

  const stage3 = computePetMood({
    lastActivityAt: '2026-12-24T11:00:00Z',
    nextVisitAt: '2026-12-25T12:00:00Z', // 1 day
    nowMs: now,
  });
  assert.equal(stage3.packingStage, 3);
});

test('computeClipReward unlocks welcome outfit on clip #1, every 3rd clip, and one-time both-posted bonus', () => {
  const first = computeClipReward({
    foodCount: 3,
    clipRewardCount: 0,
    unlockedOutfits: ['none'],
    bothPostedToday: false,
    lastBonusDate: null,
    localDate: '2026-12-24',
  });
  assert.equal(first.foodEarned, 2);
  assert.equal(first.unlockedOutfitIds.length, 1);

  const r1 = computeClipReward({
    foodCount: 3,
    clipRewardCount: 2,
    unlockedOutfits: ['none'],
    bothPostedToday: false,
    lastBonusDate: null,
    localDate: '2026-12-24',
  });
  assert.equal(r1.foodEarned, 2);
  assert.equal(r1.nextFoodCount, 5);
  assert.equal(r1.gotBothBonus, false);
  assert.equal(r1.unlockedOutfitIds.length, 1);

  const bonus = computeClipReward({
    foodCount: 5,
    clipRewardCount: 3,
    unlockedOutfits: r1.nextUnlockedOutfits,
    bothPostedToday: true,
    lastBonusDate: null,
    localDate: '2026-12-24',
  });
  assert.equal(bonus.gotBothBonus, true);
  assert.equal(bonus.foodEarned, 6);
  assert.equal(bonus.nextLastBonusDate, '2026-12-24');
  assert.equal(bonus.unlockedOutfitIds.length, 1);

  // Calling again same day should not double-grant the daily both-posted bonus
  const noRepeat = computeClipReward({
    foodCount: bonus.nextFoodCount,
    clipRewardCount: bonus.nextClipRewardCount,
    unlockedOutfits: bonus.nextUnlockedOutfits,
    bothPostedToday: true,
    lastBonusDate: '2026-12-24',
    localDate: '2026-12-24',
  });
  assert.equal(noRepeat.gotBothBonus, false);
  assert.equal(noRepeat.foodEarned, 2);
});

test('computeOotdReward unlocks next outfit and awards 1 snack', () => {
  const r = computeOotdReward({ foodCount: 2, unlockedOutfits: ['none'] });
  assert.equal(r.nextFoodCount, 3);
  assert.equal(r.unlockedOutfitId, PET_OUTFITS[1].id);
});
