import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CARE_UPGRADES,
  PLUSHIE_QUIPS,
  PLUSHIE_ROSTER,
  ROOM_DECOR_ITEMS,
  ROOM_LOG_KEY,
  ROOM_SPOTS_KEY,
  ROOM_SPOT_TTL_MS,
  ROOM_THEMES,
  RUB_COOLDOWN_MS,
  RUB_DISTANCE_PX,
  RUB_MAX_TICKS_PER_GESTURE,
  RUB_MAX_TICKS_PER_MINUTE,
  RUB_ROLLING_WINDOW_MS,
  SHELF_POLAROID_KEY,
  TAP_COOLDOWN_MS,
  WATCH_PICK_KEY,
  appendRoomActivityLog,
  applyDailyTaskEvent,
  buildBothBonusClaimKey,
  buildClipClaimKey,
  buildDailyTreatsClaimKey,
  buildOotdClaimKey,
  buildShelfPolaroidStoragePath,
  checkMilestoneUnlocks,
  computeAwayHearts,
  computeCareStats,
  computeCareUpgradePurchase,
  computeClipReward,
  computeDecorPurchase,
  computeFeedPlan,
  computeOotdReward,
  computePetMood,
  computeRubHeartsPerTick,
  computeShopPurchase,
  computeThemePurchase,
  countWellFedPlushies,
  encodeShelfPolaroidMeta,
  encodeSyncedRoomSpots,
  encodeWatchPickMeta,
  formatHeartCount,
  formatRoomLogAge,
  getActiveStreakDays,
  getCareUpgradeCost,
  getHungryPlushies,
  getKidTummyInfo,
  getNextStreakOutfit,
  getPartnerDailyProgress,
  getPlushieOutfit,
  getRoomThemeInfo,
  getTimeOfDayBucket,
  parseRoomActivityLog,
  parseShelfPolaroidMeta,
  parseSyncedRoomSpots,
  parseWatchPickMeta,
  getTotalTummyBars,
  getWellFedHoursLeft,
  isKidWellFed,
  pickPlushieQuip,
  previousDateString,
  toggleActiveDecor,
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

test('computeClipReward unlocks party_hat on clip #1 and awards one-time both-posted bonus snacks', () => {
  const first = computeClipReward({
    foodCount: 3,
    clipRewardCount: 0,
    unlockedOutfits: ['none'],
    bothPostedToday: false,
    lastBonusDate: null,
    localDate: '2026-12-24',
  });
  assert.equal(first.foodEarned, 3);
  assert.equal(first.nextFoodCount, 6);
  assert.deepEqual(first.unlockedOutfitIds, ['party_hat']);

  const third = computeClipReward({
    foodCount: 6,
    clipRewardCount: 2,
    unlockedOutfits: first.nextUnlockedOutfits,
    bothPostedToday: false,
    lastBonusDate: null,
    localDate: '2026-12-24',
  });
  assert.equal(third.foodEarned, 3);
  assert.equal(third.nextFoodCount, 9);
  assert.equal(third.unlockedOutfitIds.length, 0);

  const bonus = computeClipReward({
    foodCount: 9,
    clipRewardCount: 3,
    unlockedOutfits: third.nextUnlockedOutfits,
    bothPostedToday: true,
    lastBonusDate: null,
    localDate: '2026-12-24',
  });
  assert.equal(bonus.gotBothBonus, true);
  assert.equal(bonus.foodEarned, 8); // 3 base + 5 both-posted bonus
  assert.equal(bonus.nextLastBonusDate, '2026-12-24');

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
  assert.equal(noRepeat.foodEarned, 3);
});

test('computeOotdReward grants +4 snacks without handing out streak or shop outfits', () => {
  const r = computeOotdReward({ foodCount: 2 });
  assert.equal(r.foodEarned, 4);
  assert.equal(r.nextFoodCount, 6);
  assert.equal('unlockedOutfitId' in r, false);
});

test('per-kid outfits and deterministic anti-cheat claim keys', () => {
  const state = {
    equipped_outfit: 'none',
    plushie_outfits: { rogers: 'bow_tie', bows: 'crown' },
  };
  assert.equal(getPlushieOutfit(state, 'rogers'), 'bow_tie');
  assert.equal(getPlushieOutfit(state, 'bows'), 'crown');
  assert.equal(getPlushieOutfit(state, 'ellie'), 'none');

  assert.equal(buildClipClaimKey('u1', '2026-12-24', 14), 'clip:u1:2026-12-24:14');
  assert.equal(buildOotdClaimKey('u1', '2026-12-24'), 'ootd:u1:2026-12-24');
  assert.equal(buildBothBonusClaimKey('2026-12-24'), 'both_bonus:2026-12-24');
});

test('5-task daily tracker counts 1 OOTD + 2 clips + 2 feeds per partner', () => {
  const tasks = {
    '2026-12-24': {
      kris: { ootd: 1, clips: 2, feeds: 2 },
      tiff: { ootd: 1, clips: 3, feeds: 1 }, // extra clips capped at 2
    },
  };
  const kris = getPartnerDailyProgress(tasks, '2026-12-24', 'kris');
  assert.equal(kris.completedCount, 5);
  assert.equal(kris.isComplete, true);

  const tiff = getPartnerDailyProgress(tasks, '2026-12-24', 'tiff');
  assert.equal(tiff.clips, 2);
  assert.equal(tiff.completedCount, 4);
  assert.equal(tiff.isComplete, false);
});

test('both-partner streak progresses across 1, 3, 5, 10, 15 days and resets after a gap', () => {
  const partners = ['kris', 'tiff'];
  const unlockByDay = {
    1: 'bow_tie',
    3: 'scarf',
    5: 'flower_crown',
    10: 'beret',
    15: 'crown',
  };

  let dailyTasks = {};
  let streakDays = 0;
  let bestStreak = 0;
  let lastStreakDate = null;
  let unlocked = ['none'];

  const completeDay = (dateStr) => {
    const events = [
      ['kris', 'ootd'],
      ['kris', 'clip'],
      ['kris', 'clip'],
      ['kris', 'feed'],
      ['kris', 'feed'],
      ['tiff', 'ootd'],
      ['tiff', 'clip'],
      ['tiff', 'clip'],
      ['tiff', 'feed'],
      ['tiff', 'feed'],
    ];
    let lastRes = null;
    for (const [uid, taskType] of events) {
      lastRes = applyDailyTaskEvent({
        dailyTasks,
        localDate: dateStr,
        userId: uid,
        partnerIds: partners,
        taskType,
        streakDays,
        bestStreakDays: bestStreak,
        lastStreakDate,
        unlockedOutfits: unlocked,
      });
      dailyTasks = lastRes.nextDailyTasks;
      streakDays = lastRes.nextStreakDays;
      bestStreak = lastRes.nextBestStreak;
      lastStreakDate = lastRes.nextLastStreakDate;
      unlocked = [...new Set([...unlocked, ...lastRes.newlyUnlockedIds])];
    }
    return lastRes;
  };

  assert.equal(previousDateString('2026-12-01'), '2026-11-30');
  assert.equal(getNextStreakOutfit(unlocked)?.id, 'bow_tie');

  let d = '2026-12-01';
  for (let dayNum = 1; dayNum <= 15; dayNum += 1) {
    const res = completeDay(d);
    assert.equal(res.streakIncremented, true);
    assert.equal(streakDays, dayNum);
    assert.equal(bestStreak, dayNum);
    if (unlockByDay[dayNum]) {
      assert.ok(res.newlyUnlockedIds.includes(unlockByDay[dayNum]), `Day ${dayNum} should unlock ${unlockByDay[dayNum]}`);
    } else {
      assert.equal(res.newlyUnlockedIds.length, 0);
    }

    // Extra task same day must NOT double-increment the streak
    const dup = applyDailyTaskEvent({
      dailyTasks,
      localDate: d,
      userId: 'kris',
      partnerIds: partners,
      taskType: 'feed',
      streakDays,
      bestStreakDays: bestStreak,
      lastStreakDate,
      unlockedOutfits: unlocked,
    });
    assert.equal(dup.streakIncremented, false);
    assert.equal(dup.nextStreakDays, dayNum);

    // Advance one UTC calendar day
    const dt = new Date(`${d}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + 1);
    d = dt.toISOString().slice(0, 10);
  }

  assert.equal(getNextStreakOutfit(unlocked), null);
  assert.equal(getActiveStreakDays(15, '2026-12-15', '2026-12-15'), 15);
  assert.equal(getActiveStreakDays(15, '2026-12-15', '2026-12-16'), 15);
  // Soft 1-day grace cushion preserves streak across 1 missed day
  assert.equal(getActiveStreakDays(15, '2026-12-15', '2026-12-17'), 15);
  // Resets only after 2+ missed days
  assert.equal(getActiveStreakDays(15, '2026-12-15', '2026-12-18'), 0);

  // Completing a day after 1 missed day continues the streak instead of resetting
  const afterGrace = completeDay('2026-12-17');
  assert.equal(afterGrace.streakIncremented, true);
  assert.equal(afterGrace.nextStreakDays, 16);
  assert.equal(afterGrace.nextBestStreak, 16);

  // Skipping 2+ days resets current streak to 1 while preserving bestStreak = 16
  const afterGap = completeDay('2026-12-20');
  assert.equal(afterGap.streakIncremented, true);
  assert.equal(afterGap.nextStreakDays, 1);
  assert.equal(afterGap.nextBestStreak, 16);
});

test('Snack Shop purchases deduct snacks and validate eligibility', () => {
  const bought = computeShopPurchase({
    foodCount: 10,
    unlockedOutfits: ['none'],
    outfitId: 'beanie',
  });
  assert.equal(bought.nextFoodCount, 4);
  assert.ok(bought.nextUnlockedOutfits.includes('beanie'));

  assert.throws(
    () => computeShopPurchase({ foodCount: 3, unlockedOutfits: ['none'], outfitId: 'sunglasses' }),
    /Need 8 snacks/,
  );
  assert.throws(
    () => computeShopPurchase({ foodCount: 20, unlockedOutfits: ['none'], outfitId: 'crown' }),
    /cannot be bought/,
  );
  assert.throws(
    () => computeShopPurchase({ foodCount: 20, unlockedOutfits: ['none', 'beanie'], outfitId: 'beanie' }),
    /already unlocked/,
  );
});

test('activity milestones unlock party_hat at 1 clip and chef_hat at 10 feeds', () => {
  assert.deepEqual(checkMilestoneUnlocks({ clipRewardCount: 0, totalFed: 9, unlockedOutfits: ['none'] }), []);
  assert.deepEqual(checkMilestoneUnlocks({ clipRewardCount: 1, totalFed: 0, unlockedOutfits: ['none'] }), ['party_hat']);
  assert.deepEqual(
    checkMilestoneUnlocks({ clipRewardCount: 1, totalFed: 10, unlockedOutfits: ['none', 'party_hat'] }),
    ['chef_hat'],
  );
});

test('all 10 plushies have 3+ personality quips and time-of-day buckets map accurately', () => {
  for (const kid of PLUSHIE_ROSTER) {
    assert.ok(PLUSHIE_QUIPS[kid.id].length >= 3, `Need 3+ quips for ${kid.name}`);
    assert.ok(pickPlushieQuip(kid.id, 1).length > 0);
  }
  assert.equal(getTimeOfDayBucket(7), 'morning');
  assert.equal(getTimeOfDayBucket(14), 'afternoon');
  assert.equal(getTimeOfDayBucket(19), 'evening');
  assert.equal(getTimeOfDayBucket(23), 'night');
  assert.equal(getTimeOfDayBucket(2), 'night');
  assert.equal(getRoomThemeInfo('unknown').id, 'linen_loft');
  assert.equal(ROOM_THEMES.length, 7);
  assert.equal(ROOM_DECOR_ITEMS.length, 14);
});

test('room theme and decor purchases & toggles validate eligibility cleanly', () => {
  const themeBuy = computeThemePurchase({
    foodCount: 10,
    unlockedThemes: ['linen_loft'],
    themeId: 'starlight_attic',
  });
  assert.equal(themeBuy.nextFoodCount, 2);
  assert.ok(themeBuy.nextUnlockedThemes.includes('starlight_attic'));
  assert.throws(
    () => computeThemePurchase({ foodCount: 3, unlockedThemes: ['linen_loft'], themeId: 'sakura_tatami' }),
    /Need 12 snacks/,
  );

  const decorBuy = computeDecorPurchase({
    foodCount: 6,
    unlockedDecor: ['fairy_lights', 'cozy_rug'],
    decorId: 'potted_plant',
  });
  assert.equal(decorBuy.nextFoodCount, 2);
  assert.ok(decorBuy.nextUnlockedDecor.includes('potted_plant'));
  assert.throws(
    () => computeDecorPurchase({ foodCount: 2, unlockedDecor: ['fairy_lights'], decorId: 'record_player' }),
    /Need 7 snacks/,
  );

  // Toggle only unlocked items
  assert.deepEqual(
    toggleActiveDecor(['fairy_lights'], ['fairy_lights', 'cozy_rug'], 'cozy_rug'),
    ['fairy_lights', 'cozy_rug'],
  );
  assert.deepEqual(
    toggleActiveDecor(['fairy_lights', 'cozy_rug'], ['fairy_lights', 'cozy_rug'], 'fairy_lights'),
    ['cozy_rug'],
  );
  assert.deepEqual(
    toggleActiveDecor(['fairy_lights'], ['fairy_lights'], 'record_player'),
    ['fairy_lights'],
  );
});

test('Cozy Care stats scale cleanly with levels and Snuggle Pile multiplier', () => {
  assert.equal(CARE_UPGRADES.length, 5);
  const base = computeCareStats({});
  assert.equal(base.multiplier, 1);
  assert.equal(base.heartsPerTap, 1);
  assert.equal(base.heartsPerCuddleBubble, 6);
  assert.equal(base.heartsPerSnack, 15);
  assert.equal(base.passiveHeartsPerMin, 0);

  const upgraded = computeCareStats({
    soft_paws: 3, // base tap 4
    cozy_blanket: 2, // base bubble 4 + 5 + 10 = 19
    snack_crumb_joy: 1, // base snack 30
    lullaby_box: 4, // base passive 8
    snuggle_pile: 2, // 1.5x multiplier
  });
  assert.equal(upgraded.multiplier, 1.5);
  assert.equal(upgraded.heartsPerTap, 6);
  assert.equal(upgraded.heartsPerCuddleBubble, 29);
  assert.equal(upgraded.heartsPerSnack, 45);
  assert.equal(upgraded.passiveHeartsPerMin, 12);
});

test('computeCareUpgradePurchase validates cost scaling, max level, and insufficient hearts', () => {
  const lvl0Cost = getCareUpgradeCost('soft_paws', 0);
  const lvl1Cost = getCareUpgradeCost('soft_paws', 1);
  assert.equal(lvl0Cost, 15);
  assert.ok(lvl1Cost > lvl0Cost);

  const buy = computeCareUpgradePurchase({
    heartsCount: 50,
    upgrades: { soft_paws: 0 },
    upgradeId: 'soft_paws',
  });
  assert.equal(buy.nextHeartsCount, 35);
  assert.equal(buy.newLevel, 1);
  assert.equal(buy.nextUpgrades.soft_paws, 1);

  assert.throws(
    () => computeCareUpgradePurchase({ heartsCount: 10, upgrades: {}, upgradeId: 'soft_paws' }),
    /Need 15/,
  );

  assert.throws(
    () =>
      computeCareUpgradePurchase({
        heartsCount: 999999,
        upgrades: { snuggle_pile: 10 },
        upgradeId: 'snuggle_pile',
      }),
    /max level/,
  );
});

test('computeAwayHearts respects Music Box level and caps at 12 hours', () => {
  const nowMs = Date.parse('2026-12-24T12:00:00Z');
  const twoHoursAgo = '2026-12-24T10:00:00Z';
  const twoDaysAgo = '2026-12-22T12:00:00Z';

  assert.equal(
    computeAwayHearts({ upgrades: {}, lastCollectedAt: twoHoursAgo, nowMs }),
    0,
  );
  assert.equal(
    computeAwayHearts({ upgrades: { lullaby_box: 1 }, lastCollectedAt: twoHoursAgo, nowMs }),
    240, // 120m * 2
  );
  assert.equal(
    computeAwayHearts({ upgrades: { lullaby_box: 1 }, lastCollectedAt: twoDaysAgo, nowMs }),
    1440, // capped at 720m * 2
  );
});

test('formatHeartCount formats compact Cozy Care numbers', () => {
  assert.equal(formatHeartCount(0), '0');
  assert.equal(formatHeartCount(42), '42');
  assert.equal(formatHeartCount(1000), '1K');
  assert.equal(formatHeartCount(1450), '1.4K');
  assert.equal(formatHeartCount(12400), '12.4K');
  assert.equal(formatHeartCount(1200000), '1.2M');
});

test('multi-level 3-bar tummy meter, decay, feeding order, and Daily Treat Basket claim key', () => {
  const nowMs = Date.parse('2026-12-24T20:00:00Z');
  const twoHoursAgo = '2026-12-24T18:00:00Z'; // legacy ISO -> 3/3 (Full)
  const sevenHoursAgo = '2026-12-24T13:00:00Z'; // legacy ISO -> 2/3 (Happy)
  const thirteenHoursAgo = '2026-12-24T07:00:00Z'; // legacy ISO -> 1/3 (Peckish)
  const nineteenHoursAgo = '2026-12-24T01:00:00Z'; // legacy ISO -> 0/3 (Hungry)

  const mixed = {
    rogers: twoHoursAgo, // 3/3 Full
    ellie: sevenHoursAgo, // 2/3 Happy
    miffy: thirteenHoursAgo, // 1/3 Peckish
    chubs: nineteenHoursAgo, // 0/3 Hungry
    bows: { level: 1, at: twoHoursAgo }, // 1/3 Peckish
  };

  assert.equal(getKidTummyInfo(mixed, 'rogers', nowMs).level, 3);
  assert.equal(getKidTummyInfo(mixed, 'rogers', nowMs).label, 'Full');
  assert.equal(getKidTummyInfo(mixed, 'ellie', nowMs).level, 2);
  assert.equal(getKidTummyInfo(mixed, 'ellie', nowMs).label, 'Happy');
  assert.equal(getKidTummyInfo(mixed, 'miffy', nowMs).level, 1);
  assert.equal(getKidTummyInfo(mixed, 'miffy', nowMs).label, 'Peckish');
  assert.equal(getKidTummyInfo(mixed, 'chubs', nowMs).level, 0);
  assert.equal(getKidTummyInfo(mixed, 'chubs', nowMs).label, 'Hungry');
  assert.equal(getKidTummyInfo(mixed, 'bows', nowMs).level, 1);

  assert.equal(isKidWellFed(mixed, 'rogers', nowMs), true);
  assert.equal(isKidWellFed(mixed, 'ellie', nowMs), false);
  assert.equal(getWellFedHoursLeft(mixed, 'rogers', nowMs), 16);
  assert.equal(getWellFedHoursLeft(mixed, 'chubs', nowMs), 0);
  assert.equal(countWellFedPlushies(mixed, nowMs), 1);
  assert.equal(getTotalTummyBars(mixed, nowMs).current, 7); // 3+2+1+0+1
  assert.equal(getTotalTummyBars(mixed, nowMs).max, 30);

  // Hungriest first: 0/3 kids appear before 1/3 kids, and 2/3 ('ellie') is last
  const hungry = getHungryPlushies(mixed, nowMs);
  assert.equal(hungry.length, 9);
  assert.equal(hungry[hungry.length - 1], 'ellie');
  assert.equal(getKidTummyInfo(mixed, hungry[0], nowMs).level, 0);

  // All 10 hungry with >=10 cookies -> consumes 10
  const all10 = computeFeedPlan({ foodCount: 14, kidFedAt: {}, nowMs });
  assert.equal(all10.cookiesNeeded, 10);
  assert.equal(all10.kidsToFeed.length, 10);
  assert.equal(all10.allAlreadyFed, false);

  // 10 hungry with only 4 cookies -> feeds 4 hungriest for 4 cookies
  const partialCookies = computeFeedPlan({ foodCount: 4, kidFedAt: mixed, nowMs });
  assert.equal(partialCookies.cookiesNeeded, 4);
  assert.equal(partialCookies.kidsToFeed.length, 4);
  assert.ok(partialCookies.kidsToFeed.every((id) => getKidTummyInfo(mixed, id, nowMs).level === 0));

  // All 10 full (3/3) -> already fed
  const everyoneFull = Object.fromEntries(
    PLUSHIE_ROSTER.map((p) => [p.id, { level: 3, at: twoHoursAgo }]),
  );
  const fullPlan = computeFeedPlan({ foodCount: 10, kidFedAt: everyoneFull, nowMs });
  assert.equal(fullPlan.allAlreadyFed, true);
  assert.equal(fullPlan.cookiesNeeded, 0);

  // Single full targetKidId cannot be overfed
  const overfeedAttempt = computeFeedPlan({
    foodCount: 5,
    kidFedAt: mixed,
    targetKidId: 'rogers',
    nowMs,
  });
  assert.equal(overfeedAttempt.allAlreadyFed, true);
  assert.equal(overfeedAttempt.cookiesNeeded, 0);

  // Single non-full kid -> consumes 1 cookie
  const oneKid = computeFeedPlan({
    foodCount: 5,
    kidFedAt: mixed,
    targetKidId: 'bows',
    nowMs,
  });
  assert.deepEqual(oneKid.kidsToFeed, ['bows']);
  assert.equal(oneKid.cookiesNeeded, 1);

  assert.equal(buildDailyTreatsClaimKey('2026-12-24'), 'daily_treats:2026-12-24');
});

test('shelf Polaroid metadata round-trips cleanly and ignores malformed entries', () => {
  assert.equal(
    buildShelfPolaroidStoragePath('couple-1', 'photo-9'),
    'couple-1/shelf/photo-9.enc',
  );
  const encoded = encodeShelfPolaroidMeta({
    v: 1,
    path: 'couple-1/shelf/photo-9.enc',
    iv: 'abc123',
    mime: 'image/jpeg',
  });
  const parsed = parseShelfPolaroidMeta({
    rogers: 'bow_tie',
    [SHELF_POLAROID_KEY]: encoded,
  });
  assert.deepEqual(parsed, {
    v: 1,
    path: 'couple-1/shelf/photo-9.enc',
    iv: 'abc123',
    mime: 'image/jpeg',
  });
  assert.equal(getPlushieOutfit({ plushie_outfits: { [SHELF_POLAROID_KEY]: encoded } }, 'rogers'), 'none');
  assert.equal(parseShelfPolaroidMeta({ [SHELF_POLAROID_KEY]: '{not-json' }), null);
  assert.equal(parseShelfPolaroidMeta(null), null);
});

test('dual-currency Heart unlocks deduct Hearts without spending Snacks', () => {
  const boughtOutfit = computeShopPurchase({
    foodCount: 3,
    heartsCount: 100,
    unlockedOutfits: ['none'],
    outfitId: 'sprout',
  });
  assert.equal(boughtOutfit.nextFoodCount, 3);
  assert.equal(boughtOutfit.nextHeartsCount, 55);
  assert.ok(boughtOutfit.nextUnlockedOutfits.includes('sprout'));

  assert.throws(
    () =>
      computeShopPurchase({
        foodCount: 99,
        heartsCount: 100,
        unlockedOutfits: ['none'],
        outfitId: 'angel_halo',
      }),
    /Need 7500 hearts/,
  );

  const boughtTheme = computeThemePurchase({
    foodCount: 2,
    heartsCount: 600,
    unlockedThemes: ['linen_loft'],
    themeId: 'midnight_observatory',
  });
  assert.equal(boughtTheme.nextFoodCount, 2);
  assert.equal(boughtTheme.nextHeartsCount, 100);
  assert.ok(boughtTheme.nextUnlockedThemes.includes('midnight_observatory'));

  const boughtDecor = computeDecorPurchase({
    foodCount: 1,
    heartsCount: 4000,
    unlockedDecor: ['fairy_lights', 'cozy_rug'],
    decorId: 'mini_fireplace',
  });
  assert.equal(boughtDecor.nextFoodCount, 1);
  assert.equal(boughtDecor.nextHeartsCount, 800);
  assert.ok(boughtDecor.nextUnlockedDecor.includes('mini_fireplace'));
});

test('Watch Queue Tonight Pick metadata encodes and parses inside plushie_outfits safely', () => {
  const encoded = encodeWatchPickMeta({ id: 'item-42', date: '2026-12-30', by: 'kris' });
  assert.deepEqual(parseWatchPickMeta({ rogers: 'crown', [WATCH_PICK_KEY]: encoded }), {
    id: 'item-42',
    date: '2026-12-30',
    by: 'kris',
  });
  assert.equal(parseWatchPickMeta({ [WATCH_PICK_KEY]: '{bad-json' }), null);
  assert.equal(parseWatchPickMeta({}), null);
});

test('synced room spots TTL pruning and rolling room activity log helpers work cleanly', () => {
  const now = Date.parse('2026-12-30T12:00:00Z');
  const freshIso = new Date(now - 60_000).toISOString();
  const staleIso = new Date(now - ROOM_SPOT_TTL_MS - 10_000).toISOString();
  const encoded = encodeSyncedRoomSpots({
    rogers: { x: 84, y: 76, zone: 'beanbag', by: 'Tiff', at: freshIso },
    ellie: { x: 20, y: 60, zone: 'couch', by: 'kris', at: staleIso },
  });
  const parsed = parseSyncedRoomSpots({ [ROOM_SPOTS_KEY]: encoded }, now);
  assert.ok(parsed.rogers);
  assert.equal(parsed.rogers.zone, 'beanbag');
  assert.equal(parsed.ellie, undefined);

  let log = [];
  for (let i = 1; i <= 8; i += 1) {
    log = appendRoomActivityLog(log, { actor: 'Tiff', text: `action ${i}`, at: freshIso });
  }
  assert.equal(log.length, 6);
  assert.equal(log[0].text, 'action 8');
  assert.equal(parseRoomActivityLog({ [ROOM_LOG_KEY]: JSON.stringify(log) }).length, 6);
  assert.equal(formatRoomLogAge(freshIso, now), '1m ago');
  assert.equal(formatRoomLogAge(new Date(now - 5000).toISOString(), now), 'just now');
});

test('continuous petting rub rate limits and heart scaling stay balanced', () => {
  assert.equal(computeRubHeartsPerTick(1), 1);
  assert.equal(computeRubHeartsPerTick(4), 1);
  assert.equal(computeRubHeartsPerTick(12), 3);
  assert.equal(computeRubHeartsPerTick(40), 10);
  assert.ok(RUB_DISTANCE_PX >= 48);
  assert.ok(RUB_COOLDOWN_MS >= 400);
  assert.ok(RUB_MAX_TICKS_PER_GESTURE > 0 && RUB_MAX_TICKS_PER_GESTURE <= 10);
  assert.ok(RUB_ROLLING_WINDOW_MS >= 30_000);
  assert.ok(RUB_MAX_TICKS_PER_MINUTE > 0 && RUB_MAX_TICKS_PER_MINUTE <= 20);
  assert.ok(TAP_COOLDOWN_MS >= 150);
});
