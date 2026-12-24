import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getActiveWakingHours,
  getLocalClockInTimezone,
  getLowKeyHours,
  isCurrentlyPaused,
  isHourInWakingWindow,
  shouldPromptAtHour,
} from '../src/lib/promptSchedule.ts';

test('getActiveWakingHours handles normal and overnight schedules', () => {
  const normal = getActiveWakingHours(8, 22);
  assert.equal(normal[0], 8);
  assert.equal(normal[normal.length - 1], 22);
  assert.equal(normal.length, 15);
  assert.equal(isHourInWakingWindow(7, 8, 22), false);
  assert.equal(isHourInWakingWindow(22, 8, 22), true);

  const overnight = getActiveWakingHours(10, 1);
  assert.equal(overnight[0], 10);
  assert.equal(overnight[overnight.length - 1], 1);
  assert.equal(isHourInWakingWindow(23, 10, 1), true);
  assert.equal(isHourInWakingWindow(1, 10, 1), true);
  assert.equal(isHourInWakingWindow(5, 10, 1), false);
});

test('getLowKeyHours returns up to 4 evenly spaced waking hours', () => {
  const hours = getLowKeyHours(8, 22);
  assert.equal(hours.length, 4);
  assert.equal(hours[0], 8);
  assert.equal(hours[3], 22);
  assert.ok(hours[1] > hours[0] && hours[2] > hours[1]);
});

test('shouldPromptAtHour respects pause, snooze, waking window, low-key, posted, and dedup', () => {
  const base = {
    promptsPaused: false,
    promptsPausedUntil: null,
    wakeHour: 8,
    sleepHour: 22,
    promptMode: 'hourly',
    lastPromptedSlot: null,
    localDate: '2026-12-24',
    localHour: 13,
    alreadyPostedThisHour: false,
    nowMs: new Date('2026-12-24T21:00:00Z').getTime(),
  };

  assert.equal(shouldPromptAtHour(base), true);
  assert.equal(shouldPromptAtHour({ ...base, promptsPaused: true }), false);
  assert.equal(
    shouldPromptAtHour({ ...base, promptsPausedUntil: '2026-12-25T16:00:00Z' }),
    false,
  );
  assert.equal(
    shouldPromptAtHour({ ...base, promptsPausedUntil: '2026-12-24T16:00:00Z' }),
    true,
  );
  assert.equal(shouldPromptAtHour({ ...base, localHour: 3 }), false);
  assert.equal(shouldPromptAtHour({ ...base, alreadyPostedThisHour: true }), false);
  assert.equal(shouldPromptAtHour({ ...base, lastPromptedSlot: '2026-12-24-13' }), false);

  const lowKey = getLowKeyHours(8, 22);
  assert.equal(
    shouldPromptAtHour({ ...base, promptMode: 'low_key', localHour: lowKey[1] }),
    true,
  );
  assert.equal(
    shouldPromptAtHour({ ...base, promptMode: 'low_key', localHour: lowKey[1] + 1 }),
    false,
  );
});

test('isCurrentlyPaused checks both manual pause and future snooze', () => {
  const now = new Date('2026-12-24T21:00:00Z').getTime();
  assert.equal(isCurrentlyPaused({ prompts_paused: false, prompts_paused_until: null }, now), false);
  assert.equal(isCurrentlyPaused({ prompts_paused: true, prompts_paused_until: null }, now), true);
  assert.equal(
    isCurrentlyPaused({ prompts_paused: false, prompts_paused_until: '2026-12-25T10:00:00Z' }, now),
    true,
  );
  assert.equal(
    isCurrentlyPaused({ prompts_paused: false, prompts_paused_until: '2026-12-24T10:00:00Z' }, now),
    false,
  );
});

test('getLocalClockInTimezone handles different time zones accurately', () => {
  // 2026-12-24 20:00 UTC -> 12:00 PM in LA (UTC-8), 5:00 AM Dec 25 in Tokyo (UTC+9)
  const instant = new Date('2026-12-24T20:00:00Z');
  const la = getLocalClockInTimezone(instant, 'America/Los_Angeles');
  assert.equal(la.localDate, '2026-12-24');
  assert.equal(la.localHour, 12);

  const tokyo = getLocalClockInTimezone(instant, 'Asia/Tokyo');
  assert.equal(tokyo.localDate, '2026-12-25');
  assert.equal(tokyo.localHour, 5);
});
