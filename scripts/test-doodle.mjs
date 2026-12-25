import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DOODLE_PAPERS,
  MAX_DOODLE_POINTS,
  MAX_DOODLE_STAMPS,
  appendStrokePoint,
  countPayloadPoints,
  decodeDoodlePayload,
  encodeDoodlePayload,
  getPaperHex,
  isDoodleFresh,
} from '../src/lib/doodle.ts';

test('appendStrokePoint clamps coords, skips tiny moves, and enforces MAX_DOODLE_POINTS', () => {
  let pts = appendStrokePoint([], -10, 1050, 0);
  assert.deepEqual(pts, [[0, 1000]]);

  // Too close -> skipped
  pts = appendStrokePoint(pts, 2, 998, 1);
  assert.equal(pts.length, 1);

  // Far enough -> added
  pts = appendStrokePoint(pts, 20, 990, 1);
  assert.deepEqual(pts, [
    [0, 1000],
    [20, 990],
  ]);

  // At cap -> skipped
  pts = appendStrokePoint(pts, 200, 200, MAX_DOODLE_POINTS);
  assert.equal(pts.length, 2);
});

test('encodeDoodlePayload and decodeDoodlePayload round-trip cleanly with malformed fallback', () => {
  const encoded = encodeDoodlePayload({
    v: 1,
    paper: 'butter',
    note: '  miss you so much 💛  ',
    strokes: [
      { color: '#D66E63', size: 8, points: [[100, 120], [180, 240]] },
      { color: '#2D2420', size: 4, points: [] }, // empty stroke stripped
    ],
  });
  const decoded = decodeDoodlePayload(encoded);
  assert.equal(decoded.paper, 'butter');
  assert.equal(decoded.note, 'miss you so much 💛');
  assert.equal(decoded.strokes.length, 1);
  assert.equal(countPayloadPoints(decoded.strokes), 2);
  assert.equal(getPaperHex('butter'), DOODLE_PAPERS[1].hex);

  const fallback = decodeDoodlePayload('{not-json');
  assert.equal(fallback.paper, 'linen');
  assert.deepEqual(fallback.strokes, []);
});

test('doodle stamps encode, decode, clamp, and enforce MAX_DOODLE_STAMPS', () => {
  const manyStamps = Array.from({ length: MAX_DOODLE_STAMPS + 5 }, (_, idx) => ({
    kind: idx % 2 === 0 ? 'heart' : 'paw',
    x: idx === 0 ? -40 : 500,
    y: idx === 0 ? 1200 : 400,
    color: '#D66E63',
    size: idx === 0 ? 500 : 64,
  }));
  const encoded = encodeDoodlePayload({
    v: 1,
    paper: 'linen',
    strokes: [],
    stamps: manyStamps,
  });
  const decoded = decodeDoodlePayload(encoded);
  assert.equal(decoded.stamps?.length, MAX_DOODLE_STAMPS);
  assert.equal(decoded.stamps?.[0].x, 0);
  assert.equal(decoded.stamps?.[0].y, 1000);
  assert.equal(decoded.stamps?.[0].size, 140);
});

test('isDoodleFresh distinguishes recent doodles from older ones', () => {
  const nowMs = Date.parse('2026-12-24T12:00:00Z');
  assert.equal(isDoodleFresh('2026-12-24T06:00:00Z', nowMs), true);
  assert.equal(isDoodleFresh('2026-12-23T11:59:00Z', nowMs), false);
  assert.equal(isDoodleFresh('invalid', nowMs), false);
});
