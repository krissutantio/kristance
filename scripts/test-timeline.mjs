import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClipStoragePath,
  buildDayHours,
  buildSyncedMomentSlots,
  buildVoiceStoragePath,
  daysUntilExpiry,
  formatDateHeader,
  formatHourSlot,
  formatSpelledOutDate,
  formatSyncedHourBadge,
  getDayUtcBounds,
  getLocalDateString,
  getSharedCoupleDate,
  getSharedDayUtcBounds,
  getUtcHourBucket,
  shiftLocalDate,
  sortClipsChronologically,
} from '../src/lib/timeline.ts';

test('Local date formatting and shifting', () => {
  const sample = new Date(2026, 11, 24, 9, 30, 0);
  const dateStr = getLocalDateString(sample);
  assert.equal(dateStr, '2026-12-24');
  assert.equal(shiftLocalDate(dateStr, -1), '2026-12-23');
  assert.equal(shiftLocalDate(dateStr, 8), '2027-01-01');
  assert.ok(formatDateHeader('2026-12-24', '2026-12-24').startsWith('Today ·'));
  assert.ok(formatDateHeader('2026-12-23', '2026-12-24').startsWith('Yesterday ·'));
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
  assert.ok(rolloverBadge.secondary?.startsWith('1 AM'));

  const sameTz = formatSyncedHourBadge(morningBucket, 'America/Los_Angeles', 'America/Los_Angeles');
  assert.equal(sameTz.primary, '7 AM');
  assert.equal(sameTz.secondary, null);

  const vnBucket = getUtcHourBucket('2026-12-29T17:00:00Z');
  const vnBadge = formatSyncedHourBadge(vnBucket, 'Asia/Ho_Chi_Minh', 'America/New_York');
  assert.ok(vnBadge.primary.startsWith('12 AM'));
  assert.ok(vnBadge.primary.includes('GMT+7'));
  assert.ok(vnBadge.secondary?.startsWith('12 PM'));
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
