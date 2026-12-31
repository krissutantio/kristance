import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClipStoragePath,
  buildDayHours,
  buildSyncedMomentSlots,
  buildVoiceStoragePath,
  computeCoupleMidpointOffsetMinutes,
  daysUntilExpiry,
  formatClipTimestampForViewer,
  formatDateHeader,
  formatHourSlot,
  formatSpelledOutDate,
  formatSyncedHourBadge,
  formatTimezoneDelta,
  getCoupleSharedDate,
  getCoupleSharedDayUtcBounds,
  getDayUtcBounds,
  getLocalDateString,
  getSharedCoupleDate,
  getSharedDayUtcBounds,
  getTimezoneOffsetMinutes,
  getUtcHourBucket,
  inferCityFromTimezone,
  shiftLocalDate,
  sortClipsChronologically,
} from '../src/lib/timeline.ts';

test('Local date formatting and shifting', () => {
  const sample = new Date(2026, 11, 24, 9, 30, 0);
  const dateStr = getLocalDateString(sample);
  assert.equal(dateStr, '2026-12-24');
  assert.equal(shiftLocalDate(dateStr, -1), '2026-12-23');
  assert.equal(shiftLocalDate(dateStr, 8), '2027-01-01');
  assert.equal(formatDateHeader('2026-12-24', '2026-12-24'), 'Today');
  assert.equal(formatDateHeader('2026-12-23', '2026-12-24'), 'Yesterday');
  assert.ok(formatDateHeader('2026-12-22', '2026-12-24').includes('Dec 22'));
});

test('Hour slot labels format cleanly', () => {
  assert.equal(formatHourSlot(0), '12 AM');
  assert.equal(formatHourSlot(8), '8 AM');
  assert.equal(formatHourSlot(12), '12 PM');
  assert.equal(formatHourSlot(15), '3 PM');
  assert.equal(formatHourSlot(23), '11 PM');
});

test('buildDayHours orders newest-first and includes posted & current hours', () => {
  const todayHours = buildDayHours({
    selectedDate: '2026-12-24',
    todayDate: '2026-12-24',
    currentHour: 13,
    postedHours: [6],
  });
  assert.equal(todayHours[0], 13);
  assert.equal(todayHours[todayHours.length - 1], 6);

  const pastEmpty = buildDayHours({
    selectedDate: '2026-12-22',
    todayDate: '2026-12-24',
    currentHour: 13,
    postedHours: [],
  });
  assert.equal(pastEmpty[0], 22);
  assert.equal(pastEmpty[pastEmpty.length - 1], 8);

  const pastWithLate = buildDayHours({
    selectedDate: '2026-12-22',
    todayDate: '2026-12-24',
    currentHour: 13,
    postedHours: [23],
  });
  assert.equal(pastWithLate[0], 23);
  assert.equal(pastWithLate[pastWithLate.length - 1], 8);
});

test('Storage path helpers and expiry countdown', () => {
  assert.equal(buildClipStoragePath('c1', 'clip1'), 'c1/clips/clip1.enc');
  assert.equal(buildVoiceStoragePath('c1', 'r1'), 'c1/voices/r1.enc');

  const now = new Date('2026-12-24T12:00:00Z').getTime();
  assert.equal(daysUntilExpiry('2027-01-23T12:00:00Z', now), 30);
  assert.equal(daysUntilExpiry('2026-12-20T00:00:00Z', now), 0);
});

test('sortClipsChronologically orders morning to night and breaks ties by timestamp', () => {
  const sorted = sortClipsChronologically([
    { id: 'late', hour_slot: 18, recorded_at: '2026-12-24T18:10:00Z' },
    { id: 'm2', hour_slot: 9, recorded_at: '2026-12-24T09:40:00Z' },
    { id: 'm1', hour_slot: 9, recorded_at: '2026-12-24T09:05:00Z' },
    { id: 'early', hour_slot: 7, recorded_at: '2026-12-24T07:20:00Z' },
  ]);
  assert.deepEqual(
    sorted.map((c) => c.id),
    ['early', 'm1', 'm2', 'late'],
  );
});

test('getUtcHourBucket matches 7:14 AM PST and 10:22 AM EST into the same bucket', () => {
  const pst = getUtcHourBucket('2026-12-24T15:14:00Z');
  const est = getUtcHourBucket('2026-12-24T15:22:00Z');
  const nextHour = getUtcHourBucket('2026-12-24T16:01:00Z');
  assert.equal(pst, est);
  assert.equal(nextHour, pst + 1);
});

test('getDayUtcBounds returns exact UTC bounds for a local day in Los Angeles', () => {
  const bounds = getDayUtcBounds('2026-12-24', 'America/Los_Angeles');
  assert.equal(bounds.startIso, '2026-12-24T08:00:00.000Z');
  assert.equal(bounds.endIso, '2026-12-25T08:00:00.000Z');
  assert.equal(bounds.endMs - bounds.startMs, 24 * 3_600_000);
});

test('formatSyncedHourBadge handles PST/EST offset, midnight rollover, and same timezone', () => {
  const morningBucket = getUtcHourBucket('2026-12-24T15:00:00Z');
  const morningBadge = formatSyncedHourBadge(morningBucket, 'America/Los_Angeles', 'America/New_York');
  assert.ok(morningBadge.primary.startsWith('7 AM'));
  assert.ok(morningBadge.secondary?.startsWith('10 AM'));

  const rolloverBucket = getUtcHourBucket('2026-12-25T06:00:00Z');
  const rolloverBadge = formatSyncedHourBadge(rolloverBucket, 'America/Los_Angeles', 'America/New_York');
  assert.ok(rolloverBadge.primary.startsWith('10 PM'));
  assert.ok(rolloverBadge.secondary?.startsWith('Fri 1 AM'));

  const sameTz = formatSyncedHourBadge(morningBucket, 'America/Los_Angeles', 'America/Los_Angeles');
  assert.equal(sameTz.primary, '7 AM');
  assert.equal(sameTz.secondary, null);

  const vnBucket = getUtcHourBucket('2026-12-29T17:00:00Z');
  const vnBadge = formatSyncedHourBadge(vnBucket, 'Asia/Ho_Chi_Minh', 'America/New_York');
  assert.ok(vnBadge.primary.startsWith('12 AM'));
  assert.ok(vnBadge.primary.includes('GMT+7'));
  assert.ok(vnBadge.secondary?.startsWith('Tue 12 PM'));
  assert.ok(vnBadge.secondary?.includes('EST'));
});

test('buildSyncedMomentSlots sorts earliest to latest, pairs partners, and includes current bucket', () => {
  const b1 = getUtcHourBucket('2026-12-24T15:10:00Z');
  const b2 = getUtcHourBucket('2026-12-24T18:05:00Z');
  const b3 = getUtcHourBucket('2026-12-24T20:00:00Z');

  const slots = buildSyncedMomentSlots({
    clips: [
      { id: 'c-late', user_id: 'me', recorded_at: '2026-12-24T18:05:00Z' },
      { id: 'c-early-partner', user_id: 'them', recorded_at: '2026-12-24T15:22:00Z' },
      { id: 'c-early-me', user_id: 'me', recorded_at: '2026-12-24T15:10:00Z' },
    ],
    myUserId: 'me',
    includeCurrentBucket: b3,
  });

  assert.deepEqual(
    slots.map((s) => s.utcHourBucket),
    [b1, b2, b3],
  );
  assert.equal(slots[0].mine?.id, 'c-early-me');
  assert.equal(slots[0].partner?.id, 'c-early-partner');
  assert.equal(slots[1].mine?.id, 'c-late');
  assert.equal(slots[1].partner, undefined);
  assert.equal(slots[2].mine, undefined);
  assert.equal(slots[2].partner, undefined);
});

test('formatSpelledOutDate formats full month name, day, and year cleanly', () => {
  assert.equal(
    formatSpelledOutDate('2026-12-24T20:00:00Z', 'America/Los_Angeles'),
    'December 24, 2026',
  );
  assert.equal(formatSpelledOutDate('2026-12-25T06:00:00Z', 'America/Los_Angeles'), 'December 24, 2026');
  assert.equal(formatSpelledOutDate('2026-12-25T06:00:00Z', 'America/New_York'), 'December 25, 2026');
  assert.equal(formatSpelledOutDate('invalid-date'), '');
});

test('getSharedCoupleDate and getSharedDayUtcBounds return canonical UTC day bounds', () => {
  assert.equal(getSharedCoupleDate(new Date('2026-12-29T23:59:59Z')), '2026-12-29');
  assert.equal(getSharedCoupleDate(new Date('2026-12-30T00:00:00Z')), '2026-12-30');
  assert.deepEqual(getSharedDayUtcBounds('2026-12-29'), {
    startIso: '2026-12-29T00:00:00.000Z',
    endIso: '2026-12-30T00:00:00.000Z',
  });
});

test('getTimezoneOffsetMinutes and symmetric computeCoupleMidpointOffsetMinutes cover global pairs', () => {
  const winter = new Date('2026-12-30T00:00:00Z');
  assert.equal(getTimezoneOffsetMinutes('America/Los_Angeles', winter), -480);
  assert.equal(getTimezoneOffsetMinutes('America/New_York', winter), -300);
  assert.equal(getTimezoneOffsetMinutes('Asia/Ho_Chi_Minh', winter), 420);
  assert.equal(getTimezoneOffsetMinutes('Asia/Tokyo', winter), 540);
  assert.equal(getTimezoneOffsetMinutes('Asia/Kolkata', winter), 330);
  assert.equal(getTimezoneOffsetMinutes('Europe/London', winter), 0);

  // Symmetry across every pair
  const pairs = [
    ['America/Los_Angeles', 'America/Los_Angeles'],
    ['America/Los_Angeles', 'America/New_York'],
    ['Europe/London', 'America/New_York'],
    ['Asia/Tokyo', 'America/Los_Angeles'],
    ['Asia/Makassar', 'America/Los_Angeles'],
    ['Asia/Ho_Chi_Minh', 'America/New_York'],
    ['Asia/Kolkata', 'America/New_York'],
  ];
  for (const [a, b] of pairs) {
    assert.equal(
      computeCoupleMidpointOffsetMinutes(a, b, winter),
      computeCoupleMidpointOffsetMinutes(b, a, winter),
      `midpoint must be symmetric for ${a} <-> ${b}`,
    );
  }

  // Tokyo (+9) <-> LA (-8): shortest arc across Pacific dateline is 7h, midpoint is -690 (-11:30)
  assert.equal(computeCoupleMidpointOffsetMinutes('Asia/Tokyo', 'America/Los_Angeles', winter), -690);
  // LA (-8) <-> NYC (-5): midpoint is -390 (-6:30)
  assert.equal(computeCoupleMidpointOffsetMinutes('America/Los_Angeles', 'America/New_York', winter), -390);
  // Vietnam (+7) <-> NYC (-5): 12h exact span, midpoint is +60 (+1:00)
  assert.equal(computeCoupleMidpointOffsetMinutes('Asia/Ho_Chi_Minh', 'America/New_York', winter), 60);
});

test('getCoupleSharedDate rolls cleanly at 3 AM midpoint and stays identical for both phones', () => {
  // LA (-8) & NYC (-5): midpoint -6:30 -> 3:00 AM midpoint = 09:30 UTC (1:30 AM LA / 4:30 AM NYC)
  const beforeLaNyc = new Date('2026-12-30T09:29:00Z');
  const afterLaNyc = new Date('2026-12-30T09:31:00Z');
  assert.equal(getCoupleSharedDate('America/Los_Angeles', 'America/New_York', beforeLaNyc), '2026-12-29');
  assert.equal(getCoupleSharedDate('America/New_York', 'America/Los_Angeles', beforeLaNyc), '2026-12-29');
  assert.equal(getCoupleSharedDate('America/Los_Angeles', 'America/New_York', afterLaNyc), '2026-12-30');
  assert.equal(getCoupleSharedDate('America/New_York', 'America/Los_Angeles', afterLaNyc), '2026-12-30');

  // Vietnam (+7) & NYC (-5): midpoint +1:00 -> 3:00 AM midpoint = 02:00 UTC (9:00 AM VN / 9:00 PM NY)
  const vnNyBefore = new Date('2026-12-30T01:59:00Z');
  const vnNyAfter = new Date('2026-12-30T02:01:00Z');
  assert.equal(getCoupleSharedDate('Asia/Ho_Chi_Minh', 'America/New_York', vnNyBefore), '2026-12-29');
  assert.equal(getCoupleSharedDate('Asia/Ho_Chi_Minh', 'America/New_York', vnNyAfter), '2026-12-30');
  assert.equal(getCoupleSharedDate('America/New_York', 'Asia/Ho_Chi_Minh', vnNyAfter), '2026-12-30');

  // Bounds span exactly 24h and start right at 02:00 UTC
  assert.deepEqual(
    getCoupleSharedDayUtcBounds('2026-12-30', 'Asia/Ho_Chi_Minh', 'America/New_York', vnNyAfter),
    { startIso: '2026-12-30T02:00:00.000Z', endIso: '2026-12-31T02:00:00.000Z' },
  );

  // Same city (Vietnam +7): rolls at 3:00 AM local (20:00 UTC prior day)
  assert.equal(
    getCoupleSharedDate('Asia/Ho_Chi_Minh', 'Asia/Ho_Chi_Minh', new Date('2026-12-29T19:59:00Z')),
    '2026-12-29',
  );
  assert.equal(
    getCoupleSharedDate('Asia/Ho_Chi_Minh', 'Asia/Ho_Chi_Minh', new Date('2026-12-29T20:01:00Z')),
    '2026-12-30',
  );
});

test('formatTimezoneDelta, formatClipTimestampForViewer, and inferCityFromTimezone work globally', () => {
  const instant = new Date('2026-12-30T01:23:00Z'); // 8:23 AM Wed VN / 8:23 PM Tue NYC
  const vnToNy = formatTimezoneDelta('Asia/Ho_Chi_Minh', 'America/New_York', instant);
  assert.equal(vnToNy.label, '12h behind');
  assert.equal(vnToNy.isSameZone, false);
  assert.equal(vnToNy.partnerDifferentDay, true);
  assert.equal(vnToNy.partnerWeekdayShort, 'Tue');

  const nyToVn = formatTimezoneDelta('America/New_York', 'Asia/Ho_Chi_Minh', instant);
  assert.equal(nyToVn.label, '12h ahead');
  assert.equal(nyToVn.partnerDifferentDay, true);
  assert.equal(nyToVn.partnerWeekdayShort, 'Wed');

  const inToNy = formatTimezoneDelta('Asia/Kolkata', 'America/New_York', instant);
  assert.equal(inToNy.label, '10.5h behind');

  const same = formatTimezoneDelta('America/New_York', 'America/New_York', instant);
  assert.equal(same.isSameZone, true);
  assert.equal(same.label, 'Same time');

  const viewerTs = formatClipTimestampForViewer(
    '2026-12-30T01:23:00Z',
    'Asia/Ho_Chi_Minh',
    'America/New_York',
  );
  assert.equal(viewerTs.spelledDate, 'December 30, 2026');
  assert.equal(viewerTs.isDifferentZone, true);
  assert.ok(viewerTs.myTime.includes('8:23 AM'));
  assert.ok(viewerTs.partnerTime?.startsWith('Tue 8:23 PM'));

  const sameViewerTs = formatClipTimestampForViewer(
    '2026-12-30T01:23:00Z',
    'America/New_York',
    'America/New_York',
  );
  assert.equal(sameViewerTs.isDifferentZone, false);
  assert.equal(sameViewerTs.partnerTime, null);

  assert.equal(inferCityFromTimezone('Asia/Ho_Chi_Minh'), 'Ho Chi Minh');
  assert.equal(inferCityFromTimezone('America/New_York'), 'New York');
  assert.equal(inferCityFromTimezone('UTC'), null);
  assert.equal(inferCityFromTimezone('Etc/GMT+5'), null);
});
