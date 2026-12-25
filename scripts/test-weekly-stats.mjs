import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_WEEKLY_CUDDLE_POINTS,
  computeHeadToHead,
  computeWeeklyCrowns,
  computeWeeklyScore,
  emptyWeeklyCounts,
  formatWeekRange,
  getPreviousWeekKey,
  getUtcWeekKey,
} from '../src/lib/weeklyStats.ts';

test('getUtcWeekKey aligns Mon-Sun weeks cleanly across Sundays and year boundaries', () => {
  // 2026-12-21 is Monday, 2026-12-27 is Sunday
  assert.equal(getUtcWeekKey(Date.UTC(2026, 11, 21, 0, 0)), '2026-12-21');
  assert.equal(getUtcWeekKey(Date.UTC(2026, 11, 24, 18, 0)), '2026-12-21');
  assert.equal(getUtcWeekKey(Date.UTC(2026, 11, 27, 23, 59)), '2026-12-21');
  assert.equal(getUtcWeekKey(Date.UTC(2026, 11, 28, 0, 0)), '2026-12-28');
  assert.equal(getUtcWeekKey(Date.UTC(2027, 0, 1, 12, 0)), '2026-12-28');
  assert.equal(getPreviousWeekKey('2026-12-21'), '2026-12-14');
  assert.equal(formatWeekRange('2026-12-21'), 'Dec 21 – Dec 27');
});

test('computeWeeklyScore applies weights and caps cuddle points fairly', () => {
  const highCuddles = {
    ...emptyWeeklyCounts(),
    cuddles: 500, // capped at 100 pts
    feeds: 2,     // 6
    clips: 1,     // 8
    ootds: 1,     // 10
    questions: 1, // 10
    doodles: 1,   // 6
    checkins: 2,  // 8
  };
  assert.equal(computeWeeklyScore(highCuddles), MAX_WEEKLY_CUDDLE_POINTS + 6 + 8 + 10 + 10 + 6 + 8);
});

test('computeHeadToHead handles leader, tie, and empty zero-zero states', () => {
  const zero = emptyWeeklyCounts();
  const tiedZero = computeHeadToHead(zero, zero);
  assert.equal(tiedZero.leader, 'tie');
  assert.equal(tiedZero.myPct, 50);
  assert.equal(tiedZero.partnerPct, 50);

  const me = { ...zero, ootds: 2, clips: 1 }; // 28
  const partner = { ...zero, doodles: 2 }; // 12
  const res = computeHeadToHead(me, partner);
  assert.equal(res.leader, 'me');
  assert.equal(res.myScore, 28);
  assert.equal(res.partnerScore, 12);
  assert.equal(res.diff, 16);
  assert.equal(res.myPct, 70);
  assert.equal(res.partnerPct, 30);
});

test('computeWeeklyCrowns counts only completed past weeks and reports last week champ', () => {
  const rows = [
    // Current active week (should be ignored for crowns!)
    { week_key: '2026-12-21', user_id: 'me', ...emptyWeeklyCounts(), ootds: 5 },
    // Last week: partner won
    { week_key: '2026-12-14', user_id: 'me', ...emptyWeeklyCounts(), cuddles: 10 },
    { week_key: '2026-12-14', user_id: 'p', ...emptyWeeklyCounts(), ootds: 3 },
    // Two weeks ago: me won
    { week_key: '2026-12-07', user_id: 'me', ...emptyWeeklyCounts(), clips: 4 },
    { week_key: '2026-12-07', user_id: 'p', ...emptyWeeklyCounts(), cuddles: 5 },
    // Three weeks ago: tie
    { week_key: '2026-11-30', user_id: 'me', ...emptyWeeklyCounts(), ootds: 1 },
    { week_key: '2026-11-30', user_id: 'p', ...emptyWeeklyCounts(), questions: 1 },
  ];

  const crowns = computeWeeklyCrowns(rows, '2026-12-21', 'me', 'p');
  assert.equal(crowns.myCrowns, 1);
  assert.equal(crowns.partnerCrowns, 1);
  assert.equal(crowns.ties, 1);
  assert.equal(crowns.lastWeekWinner, 'partner');
  assert.equal(crowns.lastWeekMyScore, 10);
  assert.equal(crowns.lastWeekPartnerScore, 30);
});
