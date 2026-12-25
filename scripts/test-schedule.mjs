import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPartnerActivityPayload,
  getActiveWakingHours,
  getLocalClockInTimezone,
  getLowKeyHours,
  isCurrentlyPaused,
  isHourInWakingWindow,
  shouldNotifyPartnerActivity,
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

test('shouldNotifyPartnerActivity respects pause, snooze, and partner quiet hours across time zones', () => {
  // 2026-12-24 20:00 UTC -> 12:00 PM in LA, 5:00 AM Dec 25 in Tokyo
  const nowDate = new Date('2026-12-24T20:00:00Z');

  assert.deepEqual(
    shouldNotifyPartnerActivity({
      promptsPaused: false,
      promptsPausedUntil: null,
      timezone: 'America/Los_Angeles',
      wakeHour: 8,
      sleepHour: 22,
      nowDate,
    }),
    { allowed: true },
  );

  assert.deepEqual(
    shouldNotifyPartnerActivity({
      promptsPaused: true,
      promptsPausedUntil: null,
      timezone: 'America/Los_Angeles',
      wakeHour: 8,
      sleepHour: 22,
      nowDate,
    }),
    { allowed: false, reason: 'paused' },
  );

  assert.deepEqual(
    shouldNotifyPartnerActivity({
      promptsPaused: false,
      promptsPausedUntil: '2026-12-25T10:00:00Z',
      timezone: 'America/Los_Angeles',
      wakeHour: 8,
      sleepHour: 22,
      nowDate,
    }),
    { allowed: false, reason: 'paused' },
  );

  assert.deepEqual(
    shouldNotifyPartnerActivity({
      promptsPaused: false,
      promptsPausedUntil: null,
      timezone: 'Asia/Tokyo',
      wakeHour: 8,
      sleepHour: 22,
      nowDate,
    }),
    { allowed: false, reason: 'quiet_hours' },
  );
});

test('buildPartnerActivityPayload generates generic content-free payloads for all 4 events', () => {
  assert.deepEqual(buildPartnerActivityPayload('Tiff', 'new_clip'), {
    title: 'Kristance',
    body: 'Tiff shared a new hourly clip',
    tag: 'kristance-partner-clip',
  });
  assert.deepEqual(buildPartnerActivityPayload('Tiff', 'new_ootd'), {
    title: 'Kristance',
    body: "Tiff posted today's outfit",
    tag: 'kristance-partner-ootd',
  });
  assert.deepEqual(buildPartnerActivityPayload('  ', 'clip_reaction'), {
    title: 'Kristance',
    body: 'Your partner reacted to a clip',
    tag: 'kristance-partner-reaction',
  });
  assert.deepEqual(buildPartnerActivityPayload('kris', 'ootd_reaction'), {
    title: 'Kristance',
    body: 'kris reacted to an outfit',
    tag: 'kristance-partner-reaction',
  });
  assert.deepEqual(buildPartnerActivityPayload('Tiff', 'check_in'), {
    title: 'Kristance',
    body: 'Tiff sent a gentle check-in',
    tag: 'kristance-partner-checkin',
  });
  assert.deepEqual(buildPartnerActivityPayload('kris', 'daily_question'), {
    title: 'Kristance',
    body: "kris answered today's question",
    tag: 'kristance-partner-question',
  });
  assert.deepEqual(buildPartnerActivityPayload('Tiff', 'doodle'), {
    title: 'Kristance',
    body: 'Tiff left you a doodle',
    tag: 'kristance-partner-doodle',
  });
  assert.deepEqual(buildPartnerActivityPayload('kris', 'watch_queue'), {
    title: 'Kristance',
    body: 'kris added to your watch & listen queue',
    tag: 'kristance-partner-queue',
  });
  assert.deepEqual(buildPartnerActivityPayload('Tiff', 'memory_map'), {
    title: 'Kristance',
    body: 'Tiff pinned a spot on your memory map',
    tag: 'kristance-partner-map',
  });
});
