import { useEffect, useMemo, useState } from 'react';
import { Check, Cookie, Flame, Heart, Lock, Trophy, X } from 'lucide-react';
import { motion } from 'motion/react';
import { fireCozyConfetti } from '../lib/confetti';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { buyPetOutfit, ensurePetState, feedPetCrew, updatePetLook } from '../lib/petApi';
import {
  DAILY_TASK_TARGETS,
  PET_OUTFITS,
  PLUSHIE_ROSTER,
  STREAK_MILESTONES,
  computePetMood,
  getActiveStreakDays,
  getNextStreakOutfit,
  getOutfitInfo,
  getPartnerDailyProgress,
  getPlushieInfo,
  getPlushieOutfit,
  type PlushieId,
} from '../lib/petLogic';
import { formatError, supabase, type Couple, type PetStateRow, type Profile } from '../lib/supabase';
import { getLocalDateString } from '../lib/timeline';
import { PlushieArt, SuitcaseArt } from './PlushieArt';
import { Portal } from './Portal';

interface PetsScreenProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
}

export function PetsScreen({ couple, profile, partner }: PetsScreenProps) {
  const cacheKey = `pet_state:${couple.id}`;
  const [todayDate] = useState(() => getLocalDateString());
  const [petState, setPetState] = useState<PetStateRow | null>(() =>
    readOfflineCache<PetStateRow>(cacheKey),
  );
  const [loading, setLoading] = useState(() => !readOfflineCache<PetStateRow>(cacheKey));
  const [busy, setBusy] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const partnerIds = useMemo(
    () => [couple.partner_a_id, couple.partner_b_id].filter((id): id is string => Boolean(id)),
    [couple.partner_a_id, couple.partner_b_id],
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4800);
  };

  useEffect(() => {
    let active = true;
    const cached = readOfflineCache<PetStateRow>(cacheKey);
    if (cached) {
      setPetState(cached);
      setLoading(false);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }

    setError(null);

    ensurePetState(couple.id)
      .then((row) => {
        if (!active) return;
        setPetState(row);
        writeOfflineCache(cacheKey, row);
      })
      .catch((err) => {
        if (active && !cached) {
          setError(formatError(err, 'Could not load your plushie crew.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (!supabase) return;

    const channel = supabase
      .channel(`pet-state-${couple.id}`)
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

  const moodInfo = useMemo(
    () =>
      computePetMood({
        lastActivityAt: petState?.last_activity_at ?? null,
        nextVisitAt: couple.next_visit_at ?? null,
      }),
    [petState?.last_activity_at, couple.next_visit_at],
  );

  const handleFeed = async () => {
    if (!petState || petState.food_count <= 0) return;
    setError(null);
    setBusy(true);
    try {
      const { state: updated, message } = await feedPetCrew(
        couple.id,
        profile.id,
        partnerIds,
        todayDate,
        petState,
      );
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
      setHeartPop(true);
      setTimeout(() => setHeartPop(false), 900);
      if (message) {
        showToast(message);
        fireCozyConfetti();
      }
    } catch (err) {
      setError(formatError(err, 'Could not feed the crew.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectPlushie = async (id: PlushieId) => {
    if (!petState || petState.featured_plushie === id) return;
    setError(null);
    try {
      const updated = await updatePetLook(couple.id, { featured_plushie: id });
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
    } catch (err) {
      setError(formatError(err, 'Could not switch spotlight plushie.'));
    }
  };

  const handleEquipOutfit = async (outfitId: string) => {
    if (!petState) return;
    if (!petState.unlocked_outfits.includes(outfitId)) return;

    const featuredId = getPlushieInfo(petState.featured_plushie).id;
    const currentForKid = getPlushieOutfit(petState, featuredId);
    if (currentForKid === outfitId) return;

    const nextMap: Record<string, string> = {
      ...(petState.plushie_outfits ?? {}),
      [featuredId]: outfitId,
    };

    setError(null);
    try {
      const updated = await updatePetLook(couple.id, {
        equipped_outfit: outfitId,
        plushie_outfits: nextMap,
      });
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
    } catch (err) {
      setError(formatError(err, 'Could not change outfit.'));
    }
  };

  const handleBuyOutfit = async (outfitId: string) => {
    if (!petState || busy) return;
    setError(null);
    setBusy(true);
    try {
      const { state: bought, outfit } = await buyPetOutfit(couple.id, outfitId, petState);
      const featuredId = getPlushieInfo(bought.featured_plushie).id;
      const equipped = await updatePetLook(couple.id, {
        equipped_outfit: outfit.id,
        plushie_outfits: {
          ...(bought.plushie_outfits ?? {}),
          [featuredId]: outfit.id,
        },
      });
      setPetState(equipped);
      writeOfflineCache(cacheKey, equipped);
      fireCozyConfetti();
      showToast(`Bought & equipped ${outfit.label} on ${getPlushieInfo(featuredId).name}!`);
    } catch (err) {
      setError(formatError(err, 'Could not buy outfit.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <section className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
        Waking up the plushie crew...
      </section>
    );
  }

  if (!petState) {
    return (
      <section className="card">
        <h2 className="card-title">Plushie room unavailable offline</h2>
        {error && <div className="notice notice-danger">{error}</div>}
        <p className="helper-text">
          Reconnect once so your plushie room can save to this iPhone for offline visits.
        </p>
        <details className="sub-panel">
          <summary>Troubleshooting</summary>
          <div className="sub-panel-body">
            <p className="helper-text">
              If this keeps happening while online, check that the database setup scripts in <code>docs/SETUP.md</code> have all been run in Supabase.
            </p>
          </div>
        </details>
      </section>
    );
  }

  const featured = getPlushieInfo(petState.featured_plushie);
  const featuredOutfitId = getPlushieOutfit(petState, featured.id);
  const currentOutfit = getOutfitInfo(featuredOutfitId);
  const unlockedSet = new Set(['none', ...(petState.unlocked_outfits ?? [])]);

  const activeStreak = getActiveStreakDays(
    petState.streak_days ?? 0,
    petState.last_streak_date ?? null,
    todayDate,
  );
  const bestStreak = Math.max(activeStreak, petState.best_streak_days ?? 0);
  const nextStreakOutfit = getNextStreakOutfit(petState.unlocked_outfits ?? []);
  const myDaily = getPartnerDailyProgress(petState.daily_tasks, todayDate, profile.id);
  const partnerDaily = partner
    ? getPartnerDailyProgress(petState.daily_tasks, todayDate, partner.id)
    : null;

  return (
    <>
      {error && <div className="notice notice-danger">{error}</div>}
      {toast && (
        <Portal>
          <div className="floating-toast" role="status">
            <span>{toast}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss"
              onClick={() => setToast(null)}
            >
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        </Portal>
      )}

      <section className="card pet-stage-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{featured.name} &amp; Friends</h2>
            <p className="card-desc">{featured.species} · {currentOutfit.label}</p>
          </div>
          <span
            className={`badge ${
              moodInfo.mood === 'napping'
                ? 'badge-soft'
                : moodInfo.mood === 'packing'
                  ? 'badge-amber'
                  : 'badge-sage'
            }`}
          >
            {moodInfo.statusLabel}
          </span>
        </div>

        <div className={`pet-room ${moodInfo.mood === 'napping' ? 'napping' : ''}`}>
          {heartPop && (
            <span className="heart-pop" aria-hidden="true" style={{ color: 'var(--primary)' }}>
              <Heart size={28} fill="currentColor" strokeWidth={1.8} />
            </span>
          )}
          {moodInfo.mood === 'napping' && <span className="zzz-float" aria-hidden="true">z z</span>}

          <div className={`pet-spotlight ${moodInfo.mood === 'napping' ? 'asleep' : 'alive'}`}>
            <PlushieArt
              id={featured.id}
              size={146}
              sleeping={moodInfo.mood === 'napping'}
              outfitId={featuredOutfitId}
            />
          </div>

          {moodInfo.packingStage > 0 && (
            <div className="suitcase-wrap">
              <SuitcaseArt stage={moodInfo.packingStage as 1 | 2 | 3} />
            </div>
          )}
        </div>

        <p className="helper-text" style={{ textAlign: 'center' }}>
          {moodInfo.statusMessage}
        </p>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={busy || petState.food_count <= 0}
          onClick={() => void handleFeed()}
        >
          <Cookie size={17} strokeWidth={2.1} aria-hidden="true" />
          <span>
            {petState.food_count > 0
              ? `Feed Snack (${petState.food_count} left)`
              : 'No snacks yet — post a clip or OOTD!'}
          </span>
        </button>

        <div className="pet-stats-row">
          <span>Fed together: <strong>{petState.total_fed}×</strong></span>
          <span>Outfits: <strong>{unlockedSet.size} / {PET_OUTFITS.length}</strong></span>
        </div>
      </section>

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
          <span className={`badge inline-icon ${activeStreak > 0 ? 'badge-amber' : 'badge-soft'}`} style={{ gap: 4 }}>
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
              summary: partnerDaily ?? { ootd: 0, clips: 0, feeds: 0, completedCount: 0, isComplete: false },
            },
          ].map(({ name, summary }) => (
            <div key={name} className={`task-partner-box ${summary.isComplete ? 'complete' : ''}`}>
              <div className="task-partner-head">
                <strong>{name}</strong>
                <span className={`badge inline-icon ${summary.isComplete ? 'badge-sage' : 'badge-soft'}`} style={{ gap: 3 }}>
                  {summary.isComplete && <Check size={12} strokeWidth={2.8} aria-hidden="true" />}
                  <span>{summary.completedCount}/5</span>
                </span>
              </div>
              <div className="task-chips">
                <span className={`task-chip ${summary.ootd >= DAILY_TASK_TARGETS.ootd ? 'done' : ''}`}>
                  <span>OOTD</span>
                  <span>{summary.ootd}/{DAILY_TASK_TARGETS.ootd}</span>
                </span>
                <span className={`task-chip ${summary.clips >= DAILY_TASK_TARGETS.clips ? 'done' : ''}`}>
                  <span>Clips</span>
                  <span>{summary.clips}/{DAILY_TASK_TARGETS.clips}</span>
                </span>
                <span className={`task-chip ${summary.feeds >= DAILY_TASK_TARGETS.feeds ? 'done' : ''}`}>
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

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">All 10 Kids</h2>
            <p className="card-desc">Each plushie wears their own outfit — tap to spotlight &amp; dress them.</p>
          </div>
        </div>

        <div className="plushie-grid">
          {PLUSHIE_ROSTER.map((kid) => {
            const active = kid.id === featured.id;
            const kidOutfit = getPlushieOutfit(petState, kid.id);
            return (
              <motion.button
                key={kid.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                className={`plushie-tile ${active ? 'active' : ''}`}
                onClick={() => void handleSelectPlushie(kid.id)}
              >
                <PlushieArt
                  id={kid.id}
                  size={46}
                  sleeping={moodInfo.mood === 'napping'}
                  outfitId={kidOutfit}
                />
                <span className="plushie-name">{kid.name}</span>
              </motion.button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Wardrobe &amp; Shop for {featured.name}</h2>
            <p className="card-desc">
              Equip unlocked outfits, buy skins with Cozy Snacks, or earn exclusives from streaks &amp; milestones.
            </p>
          </div>
        </div>

        <div className="wardrobe-grid">
          {PET_OUTFITS.map((item) => {
            const unlocked = unlockedSet.has(item.id);
            const equipped = featuredOutfitId === item.id;
            const canBuy = item.unlock.kind === 'shop' && !unlocked && petState.food_count >= item.unlock.cost;

            let subContent = <span>Unlocked</span>;
            if (equipped) {
              subContent = <span>Equipped</span>;
            } else if (!unlocked) {
              if (item.unlock.kind === 'shop') {
                subContent = (
                  <>
                    <Cookie size={11} strokeWidth={2.2} aria-hidden="true" />
                    <span>Buy · {item.unlock.cost}</span>
                  </>
                );
              } else if (item.unlock.kind === 'streak') {
                subContent = (
                  <>
                    <Flame size={11} strokeWidth={2.2} aria-hidden="true" />
                    <span>{item.unlock.days}d streak</span>
                  </>
                );
              } else if (item.unlock.kind === 'milestone') {
                subContent = (
                  <>
                    <Trophy size={11} strokeWidth={2.2} aria-hidden="true" />
                    <span>{item.unlock.hint}</span>
                  </>
                );
              }
            }

            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={unlocked || canBuy ? { scale: 0.96 } : undefined}
                className={`wardrobe-chip ${equipped ? 'active' : ''} ${canBuy ? 'shop-buy' : ''} ${!unlocked && !canBuy ? 'locked' : ''}`}
                disabled={busy || (!unlocked && !canBuy)}
                onClick={() => {
                  if (unlocked) void handleEquipOutfit(item.id);
                  else if (canBuy) void handleBuyOutfit(item.id);
                }}
              >
                <span style={{ fontSize: 18, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 22 }}>
                  {unlocked || item.unlock.kind === 'shop' ? (
                    item.icon
                  ) : (
                    <Lock size={16} strokeWidth={2.1} aria-hidden="true" />
                  )}
                </span>
                <span className="wardrobe-chip-meta">
                  <span>{item.label}</span>
                  <span className="wardrobe-chip-sub">{subContent}</span>
                </span>
              </motion.button>
            );
          })}
        </div>
      </section>
    </>
  );
}
