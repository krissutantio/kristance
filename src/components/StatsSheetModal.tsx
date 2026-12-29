import { useEffect, useState } from 'react';
import { Check, Flame } from 'lucide-react';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { ensurePetState } from '../lib/petApi';
import {
  DAILY_TASK_TARGETS,
  STREAK_MILESTONES,
  getActiveStreakDays,
  getNextStreakOutfit,
  getPartnerDailyProgress,
} from '../lib/petLogic';
import { supabase, type Couple, type PetStateRow, type Profile } from '../lib/supabase';
import { getSharedCoupleDate } from '../lib/timeline';
import { useLiveTodayDate } from '../lib/useLiveTodayDate';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { WeeklyCompetitionCard } from './WeeklyCompetitionCard';

interface StatsSheetModalProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  onClose: () => void;
}

export function StatsSheetModal({
  couple,
  profile,
  partner,
  onClose,
}: StatsSheetModalProps) {
  const cacheKey = `pet_state:${couple.id}`;
  const localTodayDate = useLiveTodayDate();
  const sharedDate = getSharedCoupleDate();
  void localTodayDate; // Keeps modal ticking across midnight
  const [petState, setPetState] = useState<PetStateRow | null>(() =>
    readOfflineCache<PetStateRow>(cacheKey),
  );

  useEffect(() => {
    let active = true;
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void ensurePetState(couple.id)
        .then((row) => {
          if (!active) return;
          setPetState(row);
          writeOfflineCache(cacheKey, row);
        })
        .catch(() => {});
    }

    if (!supabase) return;
    const channel = supabase
      .channel(`stats-pet-${couple.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pet_state', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          if (payload.new) {
            const next = payload.new as PetStateRow;
            setPetState(next);
            writeOfflineCache(cacheKey, next);
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, cacheKey]);

  const activeStreak = getActiveStreakDays(
    petState?.streak_days ?? 0,
    petState?.last_streak_date ?? null,
    sharedDate,
  );
  const bestStreak = Math.max(activeStreak, petState?.best_streak_days ?? 0);
  const nextStreakOutfit = getNextStreakOutfit(petState?.unlocked_outfits ?? []);
  const myDaily = getPartnerDailyProgress(petState?.daily_tasks, sharedDate, profile.id);
  const partnerDaily = partner
    ? getPartnerDailyProgress(petState?.daily_tasks, sharedDate, partner.id)
    : null;

  return (
    <IosSheet
      ariaLabel="Couple Stats & Streak"
      onClose={onClose}
      header={
        <ModalHeader
          title="Couple Stats"
          subtitle="Weekly Cozy Cup & daily streak"
          leftLabel="Done"
          leftIcon="close"
          onLeftClick={onClose}
        />
      }
    >
      <WeeklyCompetitionCard couple={couple} profile={profile} partner={partner} />

      <section className="card streak-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Both-Partner Daily Streak</h2>
            <p className="card-desc">
              {nextStreakOutfit && nextStreakOutfit.unlock.kind === 'streak'
                ? `Next: ${nextStreakOutfit.label} at ${nextStreakOutfit.unlock.days}d · Best: ${bestStreak}d`
                : `All streak outfits unlocked! Best: ${bestStreak}d`}
            </p>
          </div>
          <span
            className={`badge inline-icon ${activeStreak > 0 ? 'badge-amber' : 'badge-soft'}`}
            style={{ gap: 4 }}
          >
            <Flame size={13} strokeWidth={2.2} aria-hidden="true" />
            <span>{activeStreak}d</span>
          </span>
        </div>

        <div className="streak-milestones">
          {STREAK_MILESTONES.map((days) => {
            const reached = bestStreak >= days || activeStreak >= days;
            return (
              <span key={days} className={`streak-pill ${reached ? 'earned' : ''}`}>
                {days}d
              </span>
            );
          })}
        </div>

        <div className="task-pair-grid">
          {[
            { name: profile.display_name, summary: myDaily },
            {
              name: partner?.display_name ?? 'Partner',
              summary: partnerDaily ?? {
                ootd: 0,
                clips: 0,
                feeds: 0,
                completedCount: 0,
                isComplete: false,
              },
            },
          ].map(({ name, summary }) => (
            <div key={name} className={`task-partner-box ${summary.isComplete ? 'complete' : ''}`}>
              <div className="task-partner-head">
                <strong>{name}</strong>
                <span
                  className={`badge inline-icon ${summary.isComplete ? 'badge-sage' : 'badge-soft'}`}
                  style={{ gap: 3 }}
                >
                  {summary.isComplete && <Check size={12} strokeWidth={2.8} aria-hidden="true" />}
                  <span>{summary.completedCount}/5</span>
                </span>
              </div>
              <div className="task-chips">
                <span
                  className={`task-chip ${summary.ootd >= DAILY_TASK_TARGETS.ootd ? 'done' : ''}`}
                >
                  <span>OOTD</span>
                  <span>{summary.ootd}/{DAILY_TASK_TARGETS.ootd}</span>
                </span>
                <span
                  className={`task-chip ${summary.clips >= DAILY_TASK_TARGETS.clips ? 'done' : ''}`}
                >
                  <span>Clips</span>
                  <span>{summary.clips}/{DAILY_TASK_TARGETS.clips}</span>
                </span>
                <span
                  className={`task-chip ${summary.feeds >= DAILY_TASK_TARGETS.feeds ? 'done' : ''}`}
                >
                  <span>Feeds</span>
                  <span>{summary.feeds}/{DAILY_TASK_TARGETS.feeds}</span>
                </span>
              </div>
            </div>
          ))}
        </div>

        <p className="helper-text" style={{ textAlign: 'center' }}>
          Both finish 5 daily tasks (1 OOTD · 2 hourly clips · 2 feeds) to grow the streak.
        </p>
      </section>
    </IosSheet>
  );
}
