import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NUDGE_META,
  NUDGE_PUSH_COOLDOWN_MS,
  canSendNudgePush,
  formatPresenceStatus,
} from '../src/lib/presence.ts';

test('formatPresenceStatus handles offline, active tab, and non-today tabs cleanly', () => {
  assert.equal(formatPresenceStatus(false, 'pets', 'Tiff'), null);
  assert.equal(formatPresenceStatus(true, 'today', 'Tiff'), 'Tiff is here now');
  assert.equal(formatPresenceStatus(true, null, 'Tiff'), 'Tiff is here now');
  assert.equal(formatPresenceStatus(true, 'pets', 'Tiff'), 'Tiff is in Plushies');
  assert.equal(formatPresenceStatus(true, 'together', 'kris'), 'kris is in Together');
  assert.equal(formatPresenceStatus(true, 'memories', '  '), 'Partner is in Memories');
});

test('canSendNudgePush enforces cooldown window', () => {
  const now = 1_700_000_000_000;
  assert.equal(canSendNudgePush(null, now), true);
  assert.equal(canSendNudgePush(now - NUDGE_PUSH_COOLDOWN_MS + 1000, now), false);
  assert.equal(canSendNudgePush(now - NUDGE_PUSH_COOLDOWN_MS, now), true);
});

test('NUDGE_META exposes all four warm nudge kinds', () => {
  for (const key of ['heart_wave', 'poke', 'kiss', 'squeeze']) {
    assert.ok(NUDGE_META[key]?.label);
    assert.ok(NUDGE_META[key]?.phrase);
  }
});
