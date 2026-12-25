import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMonthCalendarGrid,
  buildOotdStoragePath,
  computeCountdownParts,
  computeVisitProgress,
  deriveCityCode,
  formatMonthTitle,
  formatVisitInTimezone,
  shouldExpireOotd,
} from '../src/lib/visitOotd.ts';

test('computeCountdownParts calculates days, hours, minutes accurately', () => {
  const now = new Date('2026-12-24T12:00:00Z').getTime();
  // 2 days, 5 hours, 30 minutes later
  const target = '2026-12-26T17:30:00Z';
  const parts = computeCountdownParts(target, now);
  assert.equal(parts.isPast, false);
  assert.equal(parts.days, 2);
  assert.equal(parts.hours, 5);
  assert.equal(parts.minutes, 30);
  assert.equal(parts.totalDaysLeft, 3);

  const past = computeCountdownParts('2026-12-20T12:00:00Z', now);
  assert.equal(past.isPast, true);
  assert.equal(past.days, 0);
});

test('formatVisitInTimezone formats distinctly in different time zones', () => {
  const target = '2027-01-15T20:00:00Z';
  const la = formatVisitInTimezone(target, 'America/Los_Angeles');
  const tokyo = formatVisitInTimezone(target, 'Asia/Tokyo');
  assert.ok(la.includes('12:00 PM'));
  assert.ok(tokyo.includes('Jan 16'));
  assert.ok(tokyo.includes('5:00 AM'));
});

test('buildMonthCalendarGrid aligns December 2026 properly', () => {
  // Dec 1, 2026 is a Tuesday (day 2), 31 days total
  const grid = buildMonthCalendarGrid(2026, 11);
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0].dateStr, null);
  assert.equal(grid[1].dateStr, null);
  assert.equal(grid[2].dateStr, '2026-12-01');
  assert.equal(grid[32].dateStr, '2026-12-31');
  assert.equal(formatMonthTitle(2026, 11), 'December 2026');
});

test('Option B OOTD expiry protects starred favorites', () => {
  const now = new Date('2027-02-01T00:00:00Z').getTime();
  assert.equal(shouldExpireOotd({ is_favorite: false, expires_at: '2027-01-25T00:00:00Z' }, now), true);
  assert.equal(shouldExpireOotd({ is_favorite: true, expires_at: '2027-01-25T00:00:00Z' }, now), false);
  assert.equal(shouldExpireOotd({ is_favorite: false, expires_at: '2027-02-15T00:00:00Z' }, now), false);
  assert.equal(buildOotdStoragePath('c1', 'p1'), 'c1/ootd/p1.enc');
});

test('deriveCityCode maps known metros, falls back to 3 letters, and handles empty input', () => {
  assert.equal(deriveCityCode('Diamond Bar, California'), 'LAX');
  assert.equal(deriveCityCode('Little Neck, New York'), 'NYC');
  assert.equal(deriveCityCode('Tokyo, Japan'), 'TYO');
  assert.equal(deriveCityCode('Nashville, Tennessee'), 'NAS');
  assert.equal(deriveCityCode(''), 'YOU');
  assert.equal(deriveCityCode(null, 'US'), 'US');
});

test('computeVisitProgress handles midway, just set, and arrived states cleanly', () => {
  const target = '2027-01-20T00:00:00Z';
  const start = '2027-01-01T00:00:00Z';
  const midway = Date.parse('2027-01-10T12:00:00Z');
  assert.equal(Math.round(computeVisitProgress({ startIso: start, targetIso: target, nowMs: midway }) * 100), 50);

  const justSet = Date.parse('2027-01-01T00:00:00Z');
  assert.equal(computeVisitProgress({ startIso: start, targetIso: target, nowMs: justSet }), 0.06);

  const arrived = Date.parse('2027-01-20T01:00:00Z');
  assert.equal(computeVisitProgress({ startIso: start, targetIso: target, nowMs: arrived }), 1);
});
