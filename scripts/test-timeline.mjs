import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClipStoragePath,
  buildDayHours,
  buildVoiceStoragePath,
  daysUntilExpiry,
  formatDateHeader,
  formatHourSlot,
  getLocalDateString,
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
