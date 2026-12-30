import assert from 'node:assert/strict';
import {
  CAPSULE_PRESETS,
  buildCapsulePhotoStoragePath,
  decodeCapsulePayload,
  encodeCapsulePayload,
  formatCapsuleCountdown,
  isCapsuleUnlocked,
  sortCapsules,
} from '../src/lib/capsules.ts';
import {
  OPENED_CAPSULES_KEY,
  parseOpenedCapsuleIds,
  withOpenedCapsuleId,
} from '../src/lib/petLogic.ts';

// 1. Presets include expected cozy moments
assert.ok(CAPSULE_PRESETS.length >= 5);
assert.ok(CAPSULE_PRESETS.some((p) => p.id === 'miss_me'));

// 2. Encode/decode round-trip
const encoded = encodeCapsulePayload({
  v: 1,
  kind: 'capsule',
  title: 'Open when you miss me',
  promptId: 'miss_me',
  message: 'Look up at the stars tonight.',
  unlockAt: '2027-02-14T08:00:00.000Z',
  photoPath: 'c1/capsules/p1.enc',
  photoIv: 'iv123',
  photoMime: 'image/jpeg',
});
const decoded = decodeCapsulePayload(encoded);
assert.ok(decoded);
assert.equal(decoded.kind, 'capsule');
assert.equal(decoded.title, 'Open when you miss me');
assert.equal(decoded.message, 'Look up at the stars tonight.');
assert.equal(decoded.photoPath, 'c1/capsules/p1.enc');
assert.equal(decoded.unlockAt, '2027-02-14T08:00:00.000Z');

// 3. Rejects non-capsule legacy test pings
assert.equal(decodeCapsulePayload('{"hello":"world"}'), null);
assert.equal(decodeCapsulePayload('plain ping text'), null);
assert.equal(decodeCapsulePayload(''), null);

// 4. Time-lock evaluation
const now = Date.parse('2026-12-31T12:00:00.000Z');
assert.equal(isCapsuleUnlocked({ unlockAt: null }, now), true);
assert.equal(isCapsuleUnlocked({ unlockAt: 'not-a-date' }, now), true);
assert.equal(isCapsuleUnlocked({ unlockAt: '2026-12-31T11:59:59.000Z' }, now), true);
assert.equal(isCapsuleUnlocked({ unlockAt: '2026-12-31T15:00:00.000Z' }, now), false);

// 5. Countdown copy
assert.equal(formatCapsuleCountdown(null, now), 'Ready to unseal');
assert.equal(formatCapsuleCountdown('2026-12-31T12:30:00.000Z', now), 'Unlocks in <1h');
assert.equal(formatCapsuleCountdown('2026-12-31T17:00:00.000Z', now), 'Unlocks in 5h');
assert.equal(formatCapsuleCountdown('2027-01-03T12:00:00.000Z', now), 'Unlocks in 3d');
assert.match(formatCapsuleCountdown('2027-03-10T12:00:00.000Z', now), /Mar 10/);

// 6. Sorting puts partner unlocked-unopened first, then locked soonest-first, then opened
const sorted = sortCapsules(
  [
    {
      id: 'opened-1',
      senderId: 'partner',
      createdAt: '2026-12-30T10:00:00.000Z',
      payload: { v: 1, kind: 'capsule', title: 'Old', message: 'hi' },
    },
    {
      id: 'locked-far',
      senderId: 'partner',
      createdAt: '2026-12-30T12:00:00.000Z',
      payload: { v: 1, kind: 'capsule', title: 'Far', message: 'hi', unlockAt: '2027-02-01T00:00:00.000Z' },
    },
    {
      id: 'ready-1',
      senderId: 'partner',
      createdAt: '2026-12-29T12:00:00.000Z',
      payload: { v: 1, kind: 'capsule', title: 'Ready', message: 'hi' },
    },
    {
      id: 'locked-soon',
      senderId: 'partner',
      createdAt: '2026-12-30T11:00:00.000Z',
      payload: { v: 1, kind: 'capsule', title: 'Soon', message: 'hi', unlockAt: '2027-01-02T00:00:00.000Z' },
    },
  ],
  'me',
  new Set(['opened-1']),
  now,
);
assert.deepEqual(
  sorted.map((s) => s.id),
  ['ready-1', 'locked-soon', 'locked-far', 'opened-1'],
);

// 7. Storage path format
assert.equal(buildCapsulePhotoStoragePath('couple-1', 'abc'), 'couple-1/capsules/abc.enc');

// 8. Opened capsule sync helpers on pet_state.plushie_outfits
const nextOutfits = withOpenedCapsuleId({ rogers: 'bow_tie' }, 'cap-1');
assert.equal(nextOutfits.rogers, 'bow_tie');
assert.ok(nextOutfits[OPENED_CAPSULES_KEY]);
assert.deepEqual(parseOpenedCapsuleIds(nextOutfits), ['cap-1']);
const nextOutfits2 = withOpenedCapsuleId(nextOutfits, 'cap-1');
assert.deepEqual(parseOpenedCapsuleIds(nextOutfits2), ['cap-1']);
const nextOutfits3 = withOpenedCapsuleId(nextOutfits2, 'cap-2');
assert.deepEqual(parseOpenedCapsuleIds(nextOutfits3), ['cap-1', 'cap-2']);

console.log('test-capsules.mjs: all assertions passed');
