import assert from 'node:assert/strict';
import {
  buildReelFilename,
  computePresetDateRange,
  computeReelStats,
  filterAndSortReelClips,
  formatReelDateRange,
} from '../src/lib/keepsakeReel.ts';

// 1. Preset date ranges
assert.deepEqual(computePresetDateRange('7d', '2026-12-31'), {
  startDate: '2026-12-25',
  endDate: '2026-12-31',
});
assert.deepEqual(computePresetDateRange('14d', '2026-12-31'), {
  startDate: '2026-12-18',
  endDate: '2026-12-31',
});
assert.deepEqual(computePresetDateRange('30d', '2026-12-31'), {
  startDate: '2026-12-02',
  endDate: '2026-12-31',
});

// 2. Filtering, chronological sorting & max clip cap
const clips = [
  { id: 'out', user_id: 'me', local_date: '2026-12-01', hour_slot: 10, recorded_at: '2026-12-01T18:00:00Z', duration_ms: 3000 },
  { id: 'c3', user_id: 'partner', local_date: '2026-12-26', hour_slot: 15, recorded_at: '2026-12-26T23:00:00Z', duration_ms: 4000 },
  { id: 'c1', user_id: 'me', local_date: '2026-12-25', hour_slot: 9, recorded_at: '2026-12-25T17:00:00Z', duration_ms: 2500 },
  { id: 'c2', user_id: 'me', local_date: '2026-12-25', hour_slot: 21, recorded_at: '2026-12-26T05:00:00Z', duration_ms: 3500 },
];
const sorted = filterAndSortReelClips(clips, '2026-12-25', '2026-12-31');
assert.deepEqual(
  sorted.map((c) => c.id),
  ['c1', 'c2', 'c3'],
);
// Handles reversed start/end gracefully
const reversed = filterAndSortReelClips(clips, '2026-12-31', '2026-12-25', 2);
assert.deepEqual(
  reversed.map((c) => c.id),
  ['c2', 'c3'],
);

// 3. Human-readable date range label
assert.equal(formatReelDateRange('2026-12-25', '2026-12-25'), 'Dec 25');
assert.equal(formatReelDateRange('2026-12-25', '2026-12-31'), 'Dec 25 – Dec 31');

// 4. Stats
const stats = computeReelStats(sorted, 'me');
assert.deepEqual(stats, {
  count: 3,
  totalDurationSec: 10,
  myCount: 2,
  partnerCount: 1,
  uniqueDays: 2,
});

// 5. Filename sanitization
assert.equal(buildReelFilename('Our Weekend Together!', '2026-12-25', '.MP4'), 'our-weekend-together-2026-12-25.mp4');
assert.equal(buildReelFilename('   ', 'bad', 'webm'), 'kristance-reel-keepsake.webm');

console.log('test-keepsake-reel.mjs: all assertions passed');
