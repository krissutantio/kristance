import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Cookie, Flame, Lock, Sparkles, Trophy, X } from 'lucide-react';
import { motion } from 'motion/react';
import { fireCozyConfetti } from '../lib/confetti';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import {
  buyPetOutfit,
  buyRoomDecor,
  buyRoomTheme,
  ensurePetState,
  feedPetCrew,
  recordPlushiePets,
  selectRoomTheme,
  toggleRoomDecorItem,
  updatePetLook,
} from '../lib/petApi';
import {
  DAILY_TASK_TARGETS,
  PET_OUTFITS,
  PLUSHIE_ROSTER,
  ROOM_DECOR_ITEMS,
  ROOM_THEMES,
  STREAK_MILESTONES,
  computePetMood,
  getActiveStreakDays,
  getNextStreakOutfit,
  getOutfitInfo,
  getPartnerDailyProgress,
  getPlushieInfo,
  getPlushieOutfit,
  getRoomThemeInfo,
  type PlushieId,
  type RoomThemeId,
} from '../lib/petLogic';
import { formatError, supabase, type Couple, type PetStateRow, type Profile } from '../lib/supabase';
import { getLocalDateString } from '../lib/timeline';
import { PlushieArt } from './PlushieArt';
import { PlushieRoomScene } from './PlushieRoomScene';
import { Portal } from './Portal';

interface PetsScreenProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
}

type PetsPanelTab = 'wardrobe' | 'decor' | 'streak';

export function PetsScreen({ couple, profile, partner }: PetsScreenProps) {
  const cacheKey = `pet_state:${couple.id}`;
  const [todayDate] = useState(() => getLocalDateString());
  const [petState, setPetState] = useState<PetStateRow | null>(() =>
    readOfflineCache<PetStateRow>(cacheKey),
  );
  const [loading, setLoading] = useState(() => !readOfflineCache<PetStateRow>(cacheKey));
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<'group' | 'closeup'>('group');
  const [panelTab, setPanelTab] = useState<PetsPanelTab>('wardrobe');
  const [feedBurstKey, setFeedBurstKey] = useState(0);
  const [localPetBump, setLocalPetBump] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingPetsRef = useRef(0);
  const petFlushTimerRef = useRef<number | null>(null);
  const petStateRef = useRef<PetStateRow | null>(petState);
  petStateRef.current = petState;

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
      if (petFlushTimerRef.current !== null) window.clearTimeout(petFlushTimerRef.current);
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

  const flushPendingPets = () => {
    const delta = pendingPetsRef.current;
    const latest = petStateRef.current;
    if (delta <= 0 || !latest) return;
    pendingPetsRef.current = 0;
    void recordPlushiePets(couple.id, delta, latest)
      .then((updated) => {
        setPetState(updated);
        setLocalPetBump(0);
        writeOfflineCache(cacheKey, updated);
      })
      .catch(() => {});
  };

  const handleTapPlushieInRoom = (id: PlushieId) => {
    pendingPetsRef.current += 1;
    setLocalPetBump((n) => n + 1);

    if (petFlushTimerRef.current !== null) {
      window.clearTimeout(petFlushTimerRef.current);
    }
    petFlushTimerRef.current = window.setTimeout(flushPendingPets, 1400);

    // Also update spotlight plushie quietly when tapping a different kid
    if (petState && petState.featured_plushie !== id) {
      void updatePetLook(couple.id, { featured_plushie: id })
        .then((updated) => {
          setPetState(updated);
          writeOfflineCache(cacheKey, updated);
        })
        .catch(() => {});
    }
  };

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
      setFeedBurstKey((k) => k + 1);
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

  const handleSelectOrBuyTheme = async (themeId: RoomThemeId) => {
    if (!petState || busy) return;
    const unlocked = new Set(['linen_loft', ...(petState.unlocked_themes ?? [])]);
    setError(null);
    setBusy(true);
    try {
      if (unlocked.has(themeId)) {
        if ((petState.room_theme ?? 'linen_loft') === themeId) return;
        const updated = await selectRoomTheme(couple.id, themeId);
        setPetState(updated);
        writeOfflineCache(cacheKey, updated);
      } else {
        const { state: updated, theme } = await buyRoomTheme(couple.id, themeId, petState);
        setPetState(updated);
        writeOfflineCache(cacheKey, updated);
        fireCozyConfetti();
        showToast(`Unlocked & moved into ${theme.label}!`);
      }
    } catch (err) {
      setError(formatError(err, 'Could not update room theme.'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleOrBuyDecor = async (decorId: string) => {
    if (!petState || busy) return;
    const unlocked = new Set([
      'fairy_lights',
      'cozy_rug',
      ...(petState.unlocked_decor ?? []),
    ]);
    setError(null);
    setBusy(true);
    try {
      if (unlocked.has(decorId)) {
        const updated = await toggleRoomDecorItem(couple.id, decorId, petState);
        setPetState(updated);
        writeOfflineCache(cacheKey, updated);
      } else {
        const { state: updated, decor } = await buyRoomDecor(couple.id, decorId, petState);
        setPetState(updated);
        writeOfflineCache(cacheKey, updated);
        fireCozyConfetti();
        showToast(`Placed ${decor.label} in the plushie room!`);
      }
    } catch (err) {
      setError(formatError(err, 'Could not update room decor.'));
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
  const unlockedThemesSet = new Set(['linen_loft', ...(petState.unlocked_themes ?? [])]);
  const unlockedDecorSet = new Set([
    'fairy_lights',
    'cozy_rug',
    ...(petState.unlocked_decor ?? []),
  ]);
  const activeDecorSet = new Set(petState.room_decor ?? ['fairy_lights', 'cozy_rug']);
  const currentTheme = getRoomThemeInfo(petState.room_theme);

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
        <div className="card-header" style={{ alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="card-title">{currentTheme.label}</h2>
            <p className="card-desc">
              {featured.name} ({featured.species}) · {currentOutfit.label}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="room-view-toggle"
              onClick={() => setViewMode((m) => (m === 'group' ? 'closeup' : 'group'))}
            >
              {viewMode === 'group' ? 'Close-Up' : 'All 10'}
            </button>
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
        </div>

        <PlushieRoomScene
          petState={petState}
          mood={moodInfo.mood}
          packingStage={moodInfo.packingStage}
          viewMode={viewMode}
          selectedId={featured.id}
          feedBurstKey={feedBurstKey}
          onTapPlushie={handleTapPlushieInRoom}
        />

        <p className="helper-text" style={{ textAlign: 'center' }}>
          {viewMode === 'group'
            ? `Tap any plushie to pet & hear them talk · ${moodInfo.statusMessage}`
            : moodInfo.statusMessage}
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
              ? `Feed All 10 (${petState.food_count} snacks)`
              : 'No snacks yet — post a clip or OOTD!'}
          </span>
        </button>

        <div className="pet-stats-row">
          <span>Fed: <strong>{petState.total_fed}×</strong></span>
          <span>Cuddles: <strong>{(petState.total_pets ?? 0) + localPetBump}×</strong></span>
          <span>Outfits: <strong>{unlockedSet.size}/{PET_OUTFITS.length}</strong></span>
        </div>
      </section>

      <div className="segmented-3" role="tablist" aria-label="Plushie room panels">
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'wardrobe'}
          className={`seg-btn ${panelTab === 'wardrobe' ? 'active' : ''}`}
          onClick={() => setPanelTab('wardrobe')}
        >
          Wardrobe
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'decor'}
          className={`seg-btn ${panelTab === 'decor' ? 'active' : ''}`}
          onClick={() => setPanelTab('decor')}
        >
          Room Decor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'streak'}
          className={`seg-btn inline-icon ${panelTab === 'streak' ? 'active' : ''}`}
          style={{ justifyContent: 'center', gap: 4 }}
          onClick={() => setPanelTab('streak')}
        >
          <Flame size={13} strokeWidth={2.2} aria-hidden="true" />
          <span>Streak ({activeStreak}d)</span>
        </button>
      </div>

      {panelTab === 'wardrobe' && (
        <>
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Pick a Kid</h2>
                <p className="card-desc">Each plushie wears and keeps their own outfit.</p>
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
                  Equip unlocked outfits, buy skins with snacks, or unlock exclusives via streaks.
                </p>
              </div>
            </div>

            <div className="wardrobe-grid">
              {PET_OUTFITS.map((item) => {
                const unlocked = unlockedSet.has(item.id);
                const equipped = featuredOutfitId === item.id;
                const canBuy =
                  item.unlock.kind === 'shop' && !unlocked && petState.food_count >= item.unlock.cost;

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
      )}

      {panelTab === 'decor' && (
        <>
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Room Themes</h2>
                <p className="card-desc">Synced on both phones — pick a cozy backdrop for all 10 kids.</p>
              </div>
              <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                <Cookie size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>{petState.food_count}</span>
              </span>
            </div>

            <div className="wardrobe-grid">
              {ROOM_THEMES.map((theme) => {
                const unlocked = unlockedThemesSet.has(theme.id);
                const active = currentTheme.id === theme.id;
                const canBuy = !unlocked && petState.food_count >= theme.cost;

                return (
                  <motion.button
                    key={theme.id}
                    type="button"
                    whileTap={unlocked || canBuy ? { scale: 0.96 } : undefined}
                    className={`wardrobe-chip ${active ? 'active' : ''} ${canBuy ? 'shop-buy' : ''} ${!unlocked && !canBuy ? 'locked' : ''}`}
                    disabled={busy || (!unlocked && !canBuy)}
                    onClick={() => void handleSelectOrBuyTheme(theme.id)}
                  >
                    <span
                      className="theme-swatch"
                      style={{
                        background: `linear-gradient(135deg, ${theme.palette.wallTop} 50%, ${theme.palette.floorBot} 50%)`,
                      }}
                      aria-hidden="true"
                    />
                    <span className="wardrobe-chip-meta">
                      <span>{theme.label}</span>
                      <span className="wardrobe-chip-sub">
                        {active ? (
                          'Active'
                        ) : unlocked ? (
                          'Switch'
                        ) : (
                          <>
                            <Cookie size={11} strokeWidth={2.2} aria-hidden="true" />
                            <span>Buy · {theme.cost}</span>
                          </>
                        )}
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Furniture &amp; Props</h2>
                <p className="card-desc">Buy with Cozy Snacks and toggle props on or off anytime.</p>
              </div>
            </div>

            <div className="wardrobe-grid">
              {ROOM_DECOR_ITEMS.map((item) => {
                const unlocked = unlockedDecorSet.has(item.id);
                const isOn = activeDecorSet.has(item.id);
                const canBuy = !unlocked && petState.food_count >= item.cost;

                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={unlocked || canBuy ? { scale: 0.96 } : undefined}
                    className={`wardrobe-chip ${unlocked && isOn ? 'active' : ''} ${canBuy ? 'shop-buy' : ''} ${!unlocked && !canBuy ? 'locked' : ''}`}
                    disabled={busy || (!unlocked && !canBuy)}
                    onClick={() => void handleToggleOrBuyDecor(item.id)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 22 }}>
                      {unlocked ? (
                        <Sparkles size={16} strokeWidth={2.1} aria-hidden="true" />
                      ) : (
                        <Lock size={15} strokeWidth={2.1} aria-hidden="true" />
                      )}
                    </span>
                    <span className="wardrobe-chip-meta">
                      <span>{item.label}</span>
                      <span className="wardrobe-chip-sub">
                        {unlocked ? (
                          isOn ? 'In room · Tap to hide' : 'Hidden · Tap to place'
                        ) : (
                          <>
                            <Cookie size={11} strokeWidth={2.2} aria-hidden="true" />
                            <span>Buy · {item.cost}</span>
                          </>
                        )}
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {panelTab === 'streak' && (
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
      )}
    </>
  );
}
