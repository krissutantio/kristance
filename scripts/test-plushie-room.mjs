import assert from 'node:assert/strict';
import test from 'node:test';
import { PLUSHIE_ROSTER } from '../src/lib/petLogic.ts';
import {
  GROUP_PHOTO_SLOTS,
  PLUSHIE_PERSONALITIES,
  clampGroupPhotoCoords,
  computeVisitCountdownQuip,
  generateAwayStory,
  pickContextualPlushieQuip,
  pickDropSpotQuip,
  pickSmartRoamTarget,
  resolveRoomDropSpot,
} from '../src/lib/plushieRoom.ts';

test('resolveRoomDropSpot snaps window seat, couch, rug, and floor cleanly with bounds clamping', () => {
  const win = resolveRoomDropSpot(50, 44);
  assert.equal(win.zone, 'window');
  assert.equal(win.y, 46);
  assert.equal(win.zoneLabel, 'the window seat');

  const winEdge = resolveRoomDropSpot(34, 30);
  assert.equal(winEdge.zone, 'window');
  assert.equal(winEdge.x, 38);

  const couch = resolveRoomDropSpot(18, 56);
  assert.equal(couch.zone, 'couch');
  assert.equal(couch.y, 59.5);

  const rug = resolveRoomDropSpot(50, 82);
  assert.equal(rug.zone, 'rug');

  const floor = resolveRoomDropSpot(12, 88);
  assert.equal(floor.zone, 'floor');

  const clamped = resolveRoomDropSpot(-20, 140);
  assert.equal(clamped.x, 10);
  assert.equal(clamped.y, 91);
});

test('pickDropSpotQuip rotates cozy lines per zone', () => {
  const q1 = pickDropSpotQuip('window', 0);
  const q2 = pickDropSpotQuip('window', 1);
  assert.ok(q1.toLowerCase().includes('window'));
  assert.notEqual(q1, q2);
  assert.ok(pickDropSpotQuip('couch', 0).toLowerCase().includes('couch'));
});

test('computeVisitCountdownQuip triggers every 3rd tap within 30 days with partner fallback', () => {
  assert.equal(computeVisitCountdownQuip('Tiff', 4, 1), null);
  assert.equal(computeVisitCountdownQuip('Tiff', 45, 3), null);
  assert.equal(computeVisitCountdownQuip('Tiff', -1, 3), null);
  assert.equal(
    computeVisitCountdownQuip('Tiff', 0, 3),
    "Today's the day! Give Tiff the biggest hug!",
  );
  assert.equal(
    computeVisitCountdownQuip('Tiff', 1, 3),
    'Only 1 sleep till we see Tiff!',
  );
  assert.equal(
    computeVisitCountdownQuip('Tiff', 4, 0),
    'Only 4 days till we see Tiff!',
  );
  assert.equal(
    computeVisitCountdownQuip(null, 5, 3),
    'Counting down 5 sleeps until your partner!',
  );
});

test('GROUP_PHOTO_SLOTS includes all 10 plushies uniquely inside room bounds', () => {
  assert.equal(GROUP_PHOTO_SLOTS.length, PLUSHIE_ROSTER.length);
  const slotIds = new Set(GROUP_PHOTO_SLOTS.map((s) => s.id));
  assert.equal(slotIds.size, 10);
  for (const kid of PLUSHIE_ROSTER) {
    assert.ok(slotIds.has(kid.id), `Missing ${kid.id} in GROUP_PHOTO_SLOTS`);
  }
  for (const slot of GROUP_PHOTO_SLOTS) {
    assert.ok(slot.x >= 40 && slot.x <= 320);
    assert.ok(slot.y >= 120 && slot.y <= 260);
  }
});

test('clampGroupPhotoCoords keeps dragged plushies inside the 360x272 frame', () => {
  assert.deepEqual(clampGroupPhotoCoords(180.44, 200.56), { x: 180.4, y: 200.6 });
  assert.deepEqual(clampGroupPhotoCoords(-10, 10), { x: 26, y: 64 });
  assert.deepEqual(clampGroupPhotoCoords(999, 999), { x: 334, y: 266 });
  assert.deepEqual(clampGroupPhotoCoords(Number.NaN, Number.POSITIVE_INFINITY), {
    x: 180,
    y: 200,
  });
});

test('smart decor drop zones, personalities, roaming, contextual quips, and away stories work cleanly', () => {
  const bean = resolveRoomDropSpot(85, 78, ['beanbag']);
  assert.equal(bean.zone, 'beanbag');
  assert.equal(bean.zoneLabel, 'the cozy beanbag');

  const hearth = resolveRoomDropSpot(85, 58, ['mini_fireplace']);
  assert.equal(hearth.zone, 'hearth');

  const pillows = resolveRoomDropSpot(14, 78, ['floor_pillows']);
  assert.equal(pillows.zone, 'pillows');

  assert.equal(Object.keys(PLUSHIE_PERSONALITIES).length, 10);
  const actors = Object.fromEntries(PLUSHIE_ROSTER.map((k, i) => [k.id, { x: 12 + i * 8, y: 80 }]));
  const target = pickSmartRoamTarget({
    id: 'charles',
    activeDecor: ['record_player', 'beanbag'],
    weatherMood: 'rain',
    currentActors: actors,
    tummyLevel: 3,
    rand: () => 0.1,
  });
  assert.ok(target);
  assert.ok(target.durationScale < 1);

  assert.ok(
    pickContextualPlushieQuip({ id: 'rogers', seq: 2, tummyLevel: 0 }).includes('rumbling'),
  );
  assert.ok(
    pickContextualPlushieQuip({ id: 'rogers', seq: 1, tummyLevel: 2, outfitLabel: 'Frog Hat' }).includes('Frog Hat'),
  );

  const story = generateAwayStory({
    coupleId: 'c1',
    dateSeed: '2026-12-30:2',
    activeDecor: ['mini_fireplace', 'record_player'],
    partnerCity: 'New York, NY',
    weatherMood: 'rain',
  });
  assert.ok(story.includes('New York'));
  assert.ok(story.length > 20);
});
