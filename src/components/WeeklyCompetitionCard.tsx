import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Crown, Sparkles, Trophy } from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyChime } from '../lib/cozyAudio';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { supabase, type Couple, type PartnerWeeklyStatRow, type Profile } from '../lib/supabase';
import {
  WEEKLY_STAT_CATEGORIES,
  computeHeadToHead,
  computeWeeklyCrowns,
  emptyWeeklyCounts,
  formatWeekRange,
  formatWeekTimeRemaining,
  getPreviousWeekKey,
  getUtcWeekKey,
  sumWeeklyCounts,
} from '../lib/weeklyStats';
import { fetchCoupleWeeklyStats } from '../lib/weeklyStatsApi';
import { GlidingTabs } from './GlidingTabs';

interface WeeklyCompetitionCardProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  localPendingCuddles?: number;
}

type CupRange = 'this' | 'last' | 'all';

export function WeeklyCompetitionCard({
  couple,
  profile,
  partner,
  localPendingCuddles = 0,
}: WeeklyCompetitionCardProps) {
  const cacheKey = `weekly_stats:${couple.id}`;
  const [rows, setRows] = useState<PartnerWeeklyStatRow[]>(() =>
    readOfflineCache<PartnerWeeklyStatRow[]>(cacheKey) ?? [],
  );
  const [range, setRange] = useState<CupRange>('this');
  const [loading, setLoading] = useState(() => !readOfflineCache<PartnerWeeklyStatRow[]>(cacheKey));
  const [setupNeeded, setSetupNeeded] = useState(false);

  const currentWeekKey = useMemo(() => getUtcWeekKey(), []);
  const lastWeekKey = useMemo(() => getPreviousWeekKey(currentWeekKey), [currentWeekKey]);
  const partnerId = partner?.id ?? null;

  const refresh = useCallback(async () => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const next = await fetchCoupleWeeklyStats(couple.id);
      setRows(next);
      setSetupNeeded(false);
      writeOfflineCache(cacheKey, next);
    } catch {
      if (rows.length === 0) {
        setSetupNeeded(true);
      }
    } finally {
      setLoading(false);
    }
  }, [couple.id, cacheKey, rows.length]);

  useEffect(() => {
    void refresh();
    if (!supabase) return;

    const channel = supabase
      .channel(`weekly-stats-${couple.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'partner_weekly_stats',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          const incoming = payload.new as PartnerWeeklyStatRow | undefined;
          if (!incoming || !incoming.week_key || !incoming.user_id) return;
          setRows((prev) => {
            const next = [
              incoming,
              ...prev.filter(
                (r) => !(r.week_key === incoming.week_key && r.user_id === incoming.user_id),
              ),
            ];
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple.id, cacheKey]);

  const { myCounts, partnerCounts } = useMemo(() => {
    const mineRows =
      range === 'this'
        ? rows.filter((r) => r.user_id === profile.id && r.week_key === currentWeekKey)
        : range === 'last'
          ? rows.filter((r) => r.user_id === profile.id && r.week_key === lastWeekKey)
          : rows.filter((r) => r.user_id === profile.id);

    const partnerRows =
      !partnerId
        ? []
        : range === 'this'
          ? rows.filter((r) => r.user_id === partnerId && r.week_key === currentWeekKey)
          : range === 'last'
            ? rows.filter((r) => r.user_id === partnerId && r.week_key === lastWeekKey)
            : rows.filter((r) => r.user_id === partnerId);

    const mine = sumWeeklyCounts(mineRows.length > 0 ? mineRows : [emptyWeeklyCounts()]);
    if (localPendingCuddles > 0 && (range === 'this' || range === 'all')) {
      mine.cuddles += localPendingCuddles;
    }
    const theirs = sumWeeklyCounts(partnerRows.length > 0 ? partnerRows : [emptyWeeklyCounts()]);
    return { myCounts: mine, partnerCounts: theirs };
  }, [rows, range, profile.id, partnerId, currentWeekKey, lastWeekKey, localPendingCuddles]);

  const h2h = useMemo(
    () => computeHeadToHead(myCounts, partnerCounts),
    [myCounts, partnerCounts],
  );

  const crowns = useMemo(
    () => computeWeeklyCrowns(rows, currentWeekKey, profile.id, partnerId),
    [rows, currentWeekKey, profile.id, partnerId],
  );

  // Fire a gentle confetti reveal once per week when last week's champion appears
  useEffect(() => {
    if (loading || !crowns.lastWeekWinner) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const key = `kristance_cup_celebrated:${couple.id}:${lastWeekKey}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, '1');
      fireCozyConfetti();
      playCozyChime();
    } catch {
      // Ignore storage errors
    }
  }, [loading, crowns.lastWeekWinner, couple.id, lastWeekKey]);

  const myName = profile.display_name;
  const partnerName = partner?.display_name ?? 'Partner';

  const subtitle =
    range === 'this'
      ? formatWeekRange(currentWeekKey)
      : range === 'last'
        ? formatWeekRange(lastWeekKey)
        : 'All recorded weeks';

  const leadText =
    h2h.myScore === 0 && h2h.partnerScore === 0
      ? range === 'this'
        ? 'No points yet this week — cuddle a kiddo to kick it off!'
        : 'No activity recorded for this range yet.'
      : h2h.leader === 'me'
        ? range === 'this'
          ? `You're leading by ${h2h.diff} pts!`
          : `You won by ${h2h.diff} pts!`
        : h2h.leader === 'partner'
          ? range === 'this'
            ? `${partnerName} leads by ${h2h.diff} pts — time to cuddle the kids!`
            : `${partnerName} won by ${h2h.diff} pts!`
          : 'All tied up — neck and neck!';

  return (
    <section className="card cup-card">
      <div className="card-header" style={{ alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <h2 className="card-title inline-icon" style={{ gap: 6 }}>
            <Trophy size={17} strokeWidth={2.2} style={{ color: 'var(--amber)' }} aria-hidden="true" />
            <span>Weekly Cozy Cup</span>
          </h2>
          <p className="card-desc">{subtitle}</p>
        </div>
        {range === 'this' && (
          <span className="badge badge-soft">{formatWeekTimeRemaining()}</span>
        )}
      </div>

      <GlidingTabs
        layoutId="cup-range-tabs"
        ariaLabel="Competition period"
        value={range}
        onChange={setRange}
        options={[
          { value: 'this', label: 'This Week' },
          { value: 'last', label: 'Last Week' },
          { value: 'all', label: 'All Time' },
        ]}
      />

      {setupNeeded ? (
        <p className="helper-text" style={{ textAlign: 'center', padding: '8px 0' }}>
          Weekly Cozy Cup will appear here once stats sync.
        </p>
      ) : loading ? (
        <div
          className="map-photo-skeleton"
          style={{ height: 110, borderRadius: 14 }}
          aria-label="Loading weekly scores"
        />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={range}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
          >
            {crowns.lastWeekWinner && range === 'this' && (
              <div className="cup-champ-banner">
                <span className="cup-champ-icon" aria-hidden="true">
                  <Trophy size={16} strokeWidth={2.2} />
                </span>
                <span className="cup-champ-text">
                  {crowns.lastWeekWinner === 'me'
                    ? "You won last week's Cozy Cup!"
                    : crowns.lastWeekWinner === 'partner'
                      ? `${partnerName} won last week's Cozy Cup!`
                      : "Last week's Cozy Cup was a tie!"}
                </span>
                <button
                  type="button"
                  className="cup-champ-btn"
                  aria-label="Celebrate last week's champion"
                  onClick={() => {
                    fireCozyConfetti();
                    playCozyChime();
                  }}
                >
                  <Sparkles size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Cheer</span>
                </button>
              </div>
            )}

            <div className="cup-versus">
              <div className="cup-side mine">
                <span className="cup-name-row">
                  {h2h.leader === 'me' && h2h.myScore > 0 && (
                    <span className="cup-leader-crown" aria-label="Current leader">
                      <Crown size={14} fill="currentColor" strokeWidth={2.1} aria-hidden="true" />
                    </span>
                  )}
                  <span className="cup-side-name">{myName}</span>
                </span>
                <span className="cup-side-score">{h2h.myScore}</span>
              </div>
              <span className="cup-vs-label">vs</span>
              <div className="cup-side partner">
                <span className="cup-name-row">
                  <span className="cup-side-name">{partnerName}</span>
                  {h2h.leader === 'partner' && h2h.partnerScore > 0 && (
                    <span className="cup-leader-crown" aria-label="Current leader">
                      <Crown size={14} fill="currentColor" strokeWidth={2.1} aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="cup-side-score">{h2h.partnerScore}</span>
              </div>
            </div>

            <div className="cup-bar" aria-label={`${myName} ${h2h.myPct}% vs ${partnerName} ${h2h.partnerPct}%`}>
              <motion.div
                className="cup-bar-mine"
                initial={false}
                animate={{ width: `${h2h.myPct}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
              <motion.div
                className="cup-bar-partner"
                initial={false}
                animate={{ width: `${h2h.partnerPct}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
            </div>

            <p className="cup-lead-text">{leadText}</p>

            {(crowns.myCrowns > 0 || crowns.partnerCrowns > 0 || crowns.lastWeekWinner) && (
              <div className="cup-crowns-strip">
                <span className="inline-icon" style={{ gap: 4 }}>
                  <Crown size={13} strokeWidth={2.2} style={{ color: 'var(--amber)' }} aria-hidden="true" />
                  <span>
                    {myName}: <strong>{crowns.myCrowns}</strong> · {partnerName}:{' '}
                    <strong>{crowns.partnerCrowns}</strong>
                  </span>
                </span>
                {crowns.lastWeekWinner && (
                  <span className="cup-last-champ">
                    Last wk:{' '}
                    <strong>
                      {crowns.lastWeekWinner === 'me'
                        ? myName
                        : crowns.lastWeekWinner === 'partner'
                          ? partnerName
                          : 'Tie'}
                    </strong>
                  </span>
                )}
              </div>
            )}

            <div className="cup-table">
              {WEEKLY_STAT_CATEGORIES.map(({ key, label, pointsLabel }) => {
                const myVal = myCounts[key];
                const pVal = partnerCounts[key];
                const myLeads = myVal > pVal;
                const pLeads = pVal > myVal;
                return (
                  <div key={key} className="cup-row">
                    <span className={`cup-val mine ${myLeads ? 'lead' : ''}`}>{myVal}</span>
                    <span className="cup-cat">
                      <span className="cup-cat-label">{label}</span>
                      <span className="cup-cat-pts">{pointsLabel}</span>
                    </span>
                    <span className={`cup-val partner ${pLeads ? 'lead' : ''}`}>{pVal}</span>
                  </div>
                );
              })}
            </div>

            <p className="helper-text" style={{ textAlign: 'center' }}>
              Resets every Monday (UTC) · Cuddles cap at 100 pts/week so every moment counts.
            </p>
          </motion.div>
        </AnimatePresence>
      )}
    </section>
  );
}
