/**
 * Pure week math, scoring weights, head-to-head comparison, and weekly crown
 * calculation for the Kristance Weekly Cozy Cup. Zero DOM dependencies.
 */

export interface WeeklyStatCounts {
  cuddles: number;
  feeds: number;
  clips: number;
  ootds: number;
  questions: number;
  doodles: number;
  checkins: number;
}

export type WeeklyStatKey = keyof WeeklyStatCounts;

export const WEEKLY_POINT_WEIGHTS: Record<WeeklyStatKey, number> = {
  cuddles: 1,
  feeds: 3,
  clips: 8,
  ootds: 10,
  questions: 10,
  doodles: 6,
  checkins: 4,
};

export const MAX_WEEKLY_CUDDLE_POINTS = 100;

export const WEEKLY_STAT_CATEGORIES: Array<{
  key: WeeklyStatKey;
  label: string;
  pointsLabel: string;
}> = [
  { key: 'cuddles', label: 'Kiddo Cuddles', pointsLabel: '+1 pt (cap 100)' },
  { key: 'feeds', label: 'Kiddo Feeds', pointsLabel: '+3 pts' },
  { key: 'clips', label: 'Hourly Clips', pointsLabel: '+8 pts' },
  { key: 'ootds', label: 'Outfits (OOTD)', pointsLabel: '+10 pts' },
  { key: 'questions', label: 'Daily Question', pointsLabel: '+10 pts' },
  { key: 'doodles', label: 'Doodles', pointsLabel: '+6 pts' },
  { key: 'checkins', label: 'Check-Ins', pointsLabel: '+4 pts' },
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function emptyWeeklyCounts(): WeeklyStatCounts {
  return {
    cuddles: 0,
    feeds: 0,
    clips: 0,
    ootds: 0,
    questions: 0,
    doodles: 0,
    checkins: 0,
  };
}

function formatUtcYmd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns the UTC Monday 'YYYY-MM-DD' key for the Mon–Sun week containing dateOrMs.
 */
export function getUtcWeekKey(dateOrMs: Date | number = Date.now()): string {
  const d = typeof dateOrMs === 'number' ? new Date(dateOrMs) : new Date(dateOrMs.getTime());
  const utcMidnight = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayOfWeek = utcMidnight.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  utcMidnight.setUTCDate(utcMidnight.getUTCDate() + diffToMonday);
  return formatUtcYmd(utcMidnight);
}

export function getPreviousWeekKey(weekKey: string): string {
  const [y, m, d] = weekKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - 7);
  return formatUtcYmd(dt);
}

export function formatWeekRange(weekKey: string): string {
  const [y, m, d] = weekKey.split('-').map(Number);
  const start = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const end = new Date(start.getTime());
  end.setUTCDate(end.getUTCDate() + 6);
  const sLabel = `${SHORT_MONTHS[start.getUTCMonth()]} ${start.getUTCDate()}`;
  const eLabel = `${SHORT_MONTHS[end.getUTCMonth()]} ${end.getUTCDate()}`;
  return `${sLabel} – ${eLabel}`;
}

export function formatWeekTimeRemaining(nowMs: number = Date.now()): string {
  const currKey = getUtcWeekKey(nowMs);
  const [y, m, d] = currKey.split('-').map(Number);
  const nextMondayMs = Date.UTC(y, (m || 1) - 1, (d || 1) + 7);
  const diffMs = Math.max(0, nextMondayMs - nowMs);
  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h left`;
  const mins = Math.max(1, Math.floor(diffMs / 60_000));
  return `${mins}m left`;
}

export function computeWeeklyScore(counts: WeeklyStatCounts): number {
  const cuddlePts = Math.min(MAX_WEEKLY_CUDDLE_POINTS, Math.max(0, counts.cuddles || 0)) * WEEKLY_POINT_WEIGHTS.cuddles;
  return (
    cuddlePts +
    Math.max(0, counts.feeds || 0) * WEEKLY_POINT_WEIGHTS.feeds +
    Math.max(0, counts.clips || 0) * WEEKLY_POINT_WEIGHTS.clips +
    Math.max(0, counts.ootds || 0) * WEEKLY_POINT_WEIGHTS.ootds +
    Math.max(0, counts.questions || 0) * WEEKLY_POINT_WEIGHTS.questions +
    Math.max(0, counts.doodles || 0) * WEEKLY_POINT_WEIGHTS.doodles +
    Math.max(0, counts.checkins || 0) * WEEKLY_POINT_WEIGHTS.checkins
  );
}

export function sumWeeklyCounts(rows: WeeklyStatCounts[]): WeeklyStatCounts {
  const total = emptyWeeklyCounts();
  for (const r of rows) {
    total.cuddles += r.cuddles || 0;
    total.feeds += r.feeds || 0;
    total.clips += r.clips || 0;
    total.ootds += r.ootds || 0;
    total.questions += r.questions || 0;
    total.doodles += r.doodles || 0;
    total.checkins += r.checkins || 0;
  }
  return total;
}

export interface HeadToHeadResult {
  myScore: number;
  partnerScore: number;
  myPct: number;
  partnerPct: number;
  leader: 'me' | 'partner' | 'tie';
  diff: number;
}

export function computeHeadToHead(
  myCounts: WeeklyStatCounts,
  partnerCounts: WeeklyStatCounts,
): HeadToHeadResult {
  const myScore = computeWeeklyScore(myCounts);
  const partnerScore = computeWeeklyScore(partnerCounts);
  const total = myScore + partnerScore;
  const myPct = total > 0 ? Math.round((myScore / total) * 100) : 50;
  const partnerPct = 100 - myPct;
  const leader = myScore > partnerScore ? 'me' : partnerScore > myScore ? 'partner' : 'tie';
  return {
    myScore,
    partnerScore,
    myPct,
    partnerPct,
    leader,
    diff: Math.abs(myScore - partnerScore),
  };
}

export interface WeeklyCrownsResult {
  myCrowns: number;
  partnerCrowns: number;
  ties: number;
  lastWeekWinner: 'me' | 'partner' | 'tie' | null;
  lastWeekMyScore: number;
  lastWeekPartnerScore: number;
}

export function computeWeeklyCrowns<T extends WeeklyStatCounts & { week_key: string; user_id: string }>(
  rows: T[],
  currentWeekKey: string,
  myId: string,
  partnerId: string | null,
): WeeklyCrownsResult {
  const byWeek = new Map<string, { mine?: WeeklyStatCounts; theirs?: WeeklyStatCounts }>();
  for (const row of rows) {
    if (row.week_key >= currentWeekKey) continue; // Only completed past weeks count
    const bucket = byWeek.get(row.week_key) ?? {};
    if (row.user_id === myId) bucket.mine = row;
    else if (partnerId && row.user_id === partnerId) bucket.theirs = row;
    byWeek.set(row.week_key, bucket);
  }

  let myCrowns = 0;
  let partnerCrowns = 0;
  let ties = 0;

  for (const bucket of byWeek.values()) {
    const ms = computeWeeklyScore(bucket.mine ?? emptyWeeklyCounts());
    const ps = computeWeeklyScore(bucket.theirs ?? emptyWeeklyCounts());
    if (ms === 0 && ps === 0) continue;
    if (ms > ps) myCrowns += 1;
    else if (ps > ms) partnerCrowns += 1;
    else ties += 1;
  }

  const lastKey = getPreviousWeekKey(currentWeekKey);
  const lastBucket = byWeek.get(lastKey);
  const lastWeekMyScore = computeWeeklyScore(lastBucket?.mine ?? emptyWeeklyCounts());
  const lastWeekPartnerScore = computeWeeklyScore(lastBucket?.theirs ?? emptyWeeklyCounts());
  const lastWeekWinner: 'me' | 'partner' | 'tie' | null =
    lastWeekMyScore === 0 && lastWeekPartnerScore === 0
      ? null
      : lastWeekMyScore > lastWeekPartnerScore
        ? 'me'
        : lastWeekPartnerScore > lastWeekMyScore
          ? 'partner'
          : 'tie';

  return {
    myCrowns,
    partnerCrowns,
    ties,
    lastWeekWinner,
    lastWeekMyScore,
    lastWeekPartnerScore,
  };
}
