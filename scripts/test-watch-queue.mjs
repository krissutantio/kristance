import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeWatchQueuePayload,
  detectPlatformFromUrl,
  encodeWatchQueuePayload,
  filterWatchQueueItems,
  getAverageRating,
  pickRandomQueueItem,
  sanitizeSafeUrl,
  sortWatchQueueItems,
} from '../src/lib/watchQueue.ts';

test('sanitizeSafeUrl validates http/https URLs and blocks unsafe schemes', () => {
  assert.equal(sanitizeSafeUrl('https://open.spotify.com/track/123'), 'https://open.spotify.com/track/123');
  assert.equal(sanitizeSafeUrl('letterboxd.com/film/past-lives/'), 'https://letterboxd.com/film/past-lives/');
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeUrl('data:text/html,hi'), '');
  assert.equal(sanitizeSafeUrl('not a url'), '');
  assert.equal(sanitizeSafeUrl(''), '');
});

test('detectPlatformFromUrl recognizes popular streaming platforms', () => {
  assert.equal(detectPlatformFromUrl('https://open.spotify.com/album/xyz'), 'Spotify');
  assert.equal(detectPlatformFromUrl('https://youtu.be/abc123'), 'YouTube');
  assert.equal(detectPlatformFromUrl('https://www.netflix.com/title/800'), 'Netflix');
  assert.equal(detectPlatformFromUrl('https://letterboxd.com/film/spirited-away/'), 'Letterboxd');
  assert.equal(detectPlatformFromUrl('https://example.org/watch'), '');
});

test('encodeWatchQueuePayload and decodeWatchQueuePayload round-trip cleanly with ratings clamping', () => {
  const raw = encodeWatchQueuePayload({
    v: 1,
    title: '  Past Lives  ',
    note: '  Watch together on FaceTime  ',
    link: 'netflix.com/title/123',
    platform: ' Netflix ',
    progress: ' 01:12 ',
    ratings: { u1: 5, u2: 9, bad: -2 },
  });
  const decoded = decodeWatchQueuePayload(raw);
  assert.equal(decoded.title, 'Past Lives');
  assert.equal(decoded.note, 'Watch together on FaceTime');
  assert.equal(decoded.link, 'https://netflix.com/title/123');
  assert.equal(decoded.platform, 'Netflix');
  assert.equal(decoded.progress, '01:12');
  assert.deepEqual(decoded.ratings, { u1: 5, u2: 5, bad: 1 });
  assert.equal(getAverageRating({ u1: 5, u2: 4 }), 4.5);

  const fallback = decodeWatchQueuePayload('invalid-json');
  assert.equal(fallback.title, 'Saved item');
  assert.equal(getAverageRating(undefined), null);
});

test('filterWatchQueueItems and sortWatchQueueItems group statuses and order properly', () => {
  const items = [
    { row: { id: 'a', media_type: 'movie', status: 'queued', created_at: '2026-01-03T00:00:00Z', completed_at: null } },
    { row: { id: 'b', media_type: 'show', status: 'in_progress', created_at: '2026-01-01T00:00:00Z', completed_at: null } },
    { row: { id: 'c', media_type: 'movie', status: 'done', created_at: '2026-01-02T00:00:00Z', completed_at: '2026-01-05T00:00:00Z' } },
    { row: { id: 'd', media_type: 'music', status: 'done', created_at: '2026-01-04T00:00:00Z', completed_at: '2026-01-10T00:00:00Z' } },
    { row: { id: 'e', media_type: 'movie', status: 'queued', created_at: '2026-01-06T00:00:00Z', completed_at: null } },
  ];

  // Queue tab: in_progress pinned first, then queued newest-first
  assert.deepEqual(
    sortWatchQueueItems(filterWatchQueueItems(items, 'queue', 'all'), 'queue').map((i) => i.row.id),
    ['b', 'e', 'a'],
  );

  // Media filter inside Queue tab
  assert.deepEqual(
    sortWatchQueueItems(filterWatchQueueItems(items, 'queue', 'movie'), 'queue').map((i) => i.row.id),
    ['e', 'a'],
  );

  // Done tab: completed_at desc
  assert.deepEqual(
    sortWatchQueueItems(filterWatchQueueItems(items, 'done', 'all'), 'done').map((i) => i.row.id),
    ['d', 'c'],
  );
});

test('pickRandomQueueItem avoids immediate repeats and handles empty/single lists', () => {
  assert.equal(pickRandomQueueItem([]), null);
  assert.deepEqual(pickRandomQueueItem([{ id: 'only' }]), { id: 'only' });

  const two = [{ id: '1' }, { id: '2' }];
  assert.equal(pickRandomQueueItem(two, '1', (x) => x.id, () => 0)?.id, '2');
  assert.equal(pickRandomQueueItem(two, '2', (x) => x.id, () => 0.99)?.id, '1');
});
