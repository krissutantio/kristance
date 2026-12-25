import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChefHat,
  Coffee,
  Cookie,
  Crown,
  Disc3,
  Flame,
  Flower2,
  Gift,
  Glasses,
  Headphones,
  Heart,
  Layers,
  Lock,
  Music,
  Palette,
  PartyPopper,
  Ribbon,
  Shirt,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { fireCozyConfetti } from '../lib/confetti';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import {
  buyCareUpgrade,
  buyPetOutfit,
  buyRoomDecor,
  buyRoomTheme,
  claimDailyTreatBasket,
  collectAwayHearts,
  ensurePetState,
  feedPetCrew,
  recordPlushieCare,
  selectRoomTheme,
  toggleRoomDecorItem,
  updatePetLook,
} from '../lib/petApi';
import {
  CARE_UPGRADES,
  DAILY_TASK_TARGETS,
  DAILY_TREAT_BASKET_AMOUNT,
  PET_OUTFITS,
  PLUSHIE_ROSTER,
  ROOM_DECOR_ITEMS,
  ROOM_THEMES,
  STREAK_MILESTONES,
  computeAwayHearts,
  computeCareStats,
  computeFeedPlan,
  computePetMood,
  formatHeartCount,
  getActiveStreakDays,
  getCareUpgradeCost,
  getCareUpgradeLevel,
  getHungryPlushies,
  getKidTummyInfo,
  getNextStreakOutfit,
  getOutfitInfo,
  getPartnerDailyProgress,
  getPlushieInfo,
  getPlushieOutfit,
  getRoomThemeInfo,
  getTotalTummyBars,
  type CareUpgradeId,
  type KidTummyInfo,
  type PlushieId,
  type RoomDecorId,
  type RoomThemeId,
} from '../lib/petLogic';
import { formatError, supabase, type Couple, type PetStateRow, type Profile } from '../lib/supabase';
import { getLocalDateString } from '../lib/timeline';
import { PlushieArt } from './PlushieArt';
import { PlushieRoomScene, type CareInteractKind } from './PlushieRoomScene';
import { Portal } from './Portal';
import { playCozyChime, playCozyPop } from '../lib/cozyAudio';
import { WeeklyCompetitionCard } from './WeeklyCompetitionCard';
import { trackWeeklyStat } from '../lib/weeklyStatsApi';
import { GlidingTabs } from './GlidingTabs';

interface PetsScreenProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
}

type PetsPanelTab = 'upgrades' | 'wardrobe' | 'decor' | 'streak';

function UpgradeGlyph({ id }: { id: CareUpgradeId }) {
  const props = { size: 17, strokeWidth: 2.1, 'aria-hidden': true as const };
  switch (id) {
    case 'soft_paws':
      return <Heart {...props} />;
    case 'cozy_blanket':
      return <Sparkles {...props} />;
    case 'snack_crumb_joy':
      return <Cookie {...props} />;
    case 'lullaby_box':
      return <Music {...props} />;
    case 'snuggle_pile':
      return <Users {...props} />;
  }
}

function OutfitGlyph({ id }: { id: string }) {
  const props = { size: 17, strokeWidth: 2.05, 'aria-hidden': true as const };
  switch (id) {
    case 'none':
      return <Sparkles {...props} />;
    case 'bow_tie':
      return <Ribbon {...props} />;
    case 'scarf':
      return <Shirt {...props} />;
    case 'flower_crown':
      return <Flower2 {...props} />;
    case 'beret':
      return <Palette {...props} />;
    case 'crown':
      return <Crown {...props} />;
    case 'beanie':
      return <Snowflake {...props} />;
    case 'sunglasses':
      return <Glasses {...props} />;
    case 'bucket_hat':
      return <Sun {...props} />;
    case 'headphones':
      return <Headphones {...props} />;
    case 'party_hat':
      return <PartyPopper {...props} />;
    case 'chef_hat':
      return <ChefHat {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

function DecorGlyph({ id }: { id: RoomDecorId }) {
  const props = { size: 16, strokeWidth: 2.05, 'aria-hidden': true as const };
  switch (id) {
    case 'fairy_lights':
      return <Sparkles {...props} />;
    case 'cozy_rug':
      return <Layers {...props} />;
    case 'potted_plant':
      return <Sprout {...props} />;
    case 'tea_table':
      return <Coffee {...props} />;
    case 'bookshelf':
      return <BookOpen {...props} />;
    case 'record_player':
      return <Disc3 {...props} />;
  }
}

export function PetsScreen({ couple, profile, partner }: PetsScreenProps) {
  const cacheKey = `pet_state:${couple.id}`;
  const [todayDate] = useState(() => getLocalDateString());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [petState, setPetState] = useState<PetStateRow | null>(() =>
    readOfflineCache<PetStateRow>(cacheKey),
  );
  const [selectedPlushieId, setSelectedPlushieId] = useState<PlushieId>(() => {
    try {
      const saved = window.localStorage.getItem(`kristance_selected_plushie:${couple.id}`);
      if (saved && PLUSHIE_ROSTER.some((p) => p.id === saved)) return saved as PlushieId;
    } catch {
      // Ignore storage errors
    }
    const cached = readOfflineCache<PetStateRow>(cacheKey);
    return getPlushieInfo(cached?.featured_plushie ?? 'rogers').id;
  });
  const [loading, setLoading] = useState(() => !readOfflineCache<PetStateRow>(cacheKey));
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<'group' | 'closeup'>('group');
  const [panelTab, setPanelTab] = useState<PetsPanelTab>('upgrades');
  const [feedBurstKey, setFeedBurstKey] = useState(0);
  const [localPetBump, setLocalPetBump] = useState(0);
  const [localHeartsBump, setLocalHeartsBump] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingPetsRef = useRef(0);
  const pendingHeartsRef = useRef(0);
  const careFlushTimerRef = useRef<number | null>(null);
  const lastGroupTabRef = useRef<PetsPanelTab>('upgrades');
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
    }, 2400);
  };

  // Tick clock every 30s so passive Music Box hearts update live
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const flushPendingCare = () => {
    const petDelta = pendingPetsRef.current;
    const heartDelta = pendingHeartsRef.current;
    const latest = petStateRef.current;
    if ((petDelta <= 0 && heartDelta <= 0) || !latest) return;
    pendingPetsRef.current = 0;
    pendingHeartsRef.current = 0;
    void recordPlushieCare(couple.id, petDelta, heartDelta, latest)
      .then((updated) => {
        setPetState(updated);
        setLocalPetBump(0);
        setLocalHeartsBump(0);
        writeOfflineCache(cacheKey, updated);
      })
      .catch(() => {
        // Restore pending counts on transient failure so taps aren't lost
        pendingPetsRef.current += petDelta;
        pendingHeartsRef.current += heartDelta;
      });
    if (petDelta > 0) {
      void trackWeeklyStat(couple.id, { cuddles: petDelta });
    }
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
      if (careFlushTimerRef.current !== null) window.clearTimeout(careFlushTimerRef.current);
      // Best-effort flush when leaving the Pets tab
      const petDelta = pendingPetsRef.current;
      const heartDelta = pendingHeartsRef.current;
      const latest = petStateRef.current;
      if ((petDelta > 0 || heartDelta > 0) && latest) {
        pendingPetsRef.current = 0;
        pendingHeartsRef.current = 0;
        void recordPlushieCare(couple.id, petDelta, heartDelta, latest).catch(() => {});
      }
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

  const careStats = useMemo(
    () => computeCareStats(petState?.care_upgrades),
    [petState?.care_upgrades],
  );

  const awayHearts = useMemo(
    () =>
      computeAwayHearts({
        upgrades: petState?.care_upgrades,
        lastCollectedAt: petState?.last_hearts_collected_at,
        nowMs,
      }),
    [petState?.care_upgrades, petState?.last_hearts_collected_at, nowMs],
  );

  const scheduleCareFlush = () => {
    if (careFlushTimerRef.current !== null) {
      window.clearTimeout(careFlushTimerRef.current);
    }
    careFlushTimerRef.current = window.setTimeout(flushPendingCare, 1400);
  };

  const handleFeed = async (targetKidId?: PlushieId) => {
    if (!petState || petState.food_count <= 0 || busy) return;
    setError(null);
    setBusy(true);
    if (careFlushTimerRef.current !== null) {
      window.clearTimeout(careFlushTimerRef.current);
      careFlushTimerRef.current = null;
    }
    const petDelta = pendingPetsRef.current;
    const heartDelta = pendingHeartsRef.current;
    pendingPetsRef.current = 0;
    pendingHeartsRef.current = 0;

    try {
      const { state: updated, message, heartsEarned, fedCount } = await feedPetCrew(
        couple.id,
        profile.id,
        partnerIds,
        todayDate,
        petState,
        petDelta,
        heartDelta,
        targetKidId,
      );
      setPetState(updated);
      setLocalPetBump(0);
      setLocalHeartsBump(0);
      writeOfflineCache(cacheKey, updated);
      setFeedBurstKey((k) => k + 1);
      void trackWeeklyStat(couple.id, { feeds: fedCount, cuddles: petDelta });
      if (message) {
        playCozyChime();
        showToast(`${message} (+${formatHeartCount(heartsEarned)} hearts)`);
        fireCozyConfetti();
      } else if (!targetKidId && fedCount >= 10) {
        playCozyChime();
        showToast(`All 10 kids are well fed! (+${formatHeartCount(heartsEarned)} hearts)`);
        fireCozyConfetti();
      } else {
        playCozyPop();
      }
    } catch (err) {
      pendingPetsRef.current += petDelta;
      pendingHeartsRef.current += heartDelta;
      setError(formatError(err, 'Could not feed the crew.'));
    } finally {
      setBusy(false);
    }
  };

  const handleClaimTreatBasket = async () => {
    if (!petState || busy) return;
    setError(null);
    setBusy(true);
    try {
      const { state: updated, message, claimed } = await claimDailyTreatBasket(
        couple.id,
        todayDate,
        petState,
      );
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
      if (claimed) fireCozyConfetti();
      showToast(message);
    } catch (err) {
      setError(formatError(err, 'Could not claim Daily Treat Basket.'));
    } finally {
      setBusy(false);
    }
  };

  const persistSelectedPlushie = (id: PlushieId) => {
    setSelectedPlushieId(id);
    try {
      window.localStorage.setItem(`kristance_selected_plushie:${couple.id}`, id);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleCareInteract = ({
    id,
    kind,
  }: {
    id: PlushieId;
    kind: CareInteractKind;
  }): { heartsAwarded: number; customQuip?: string } => {
    const latest = petStateRef.current;

    // Keep selected plushie strictly local to this phone so browsing never interrupts partner
    if (selectedPlushieId !== id) {
      persistSelectedPlushie(id);
    }

    if (kind === 'snack_bubble') {
      if (latest && latest.food_count > 0 && !busy) {
        void handleFeed(id);
        return {
          heartsAwarded: careStats.heartsPerSnack,
          customQuip: `Yum! -1 snack · +${formatHeartCount(careStats.heartsPerSnack)} hearts`,
        };
      }
      // Out of snacks → still give a sweet cuddle reward
      playCozyPop();
      pendingPetsRef.current += 1;
      pendingHeartsRef.current += careStats.heartsPerTap;
      setLocalPetBump((n) => n + 1);
      setLocalHeartsBump((n) => n + careStats.heartsPerTap);
      scheduleCareFlush();
      return {
        heartsAwarded: careStats.heartsPerTap,
        customQuip: 'Out of cookies — claim basket or post!',
      };
    }

    const awarded =
      kind === 'cuddle_bubble' ? careStats.heartsPerCuddleBubble : careStats.heartsPerTap;

    pendingPetsRef.current += 1;
    pendingHeartsRef.current += awarded;
    setLocalPetBump((n) => n + 1);
    setLocalHeartsBump((n) => n + awarded);
    scheduleCareFlush();

    return { heartsAwarded: awarded };
  };

  const handleBuyUpgrade = async (upgradeId: CareUpgradeId) => {
    if (!petState || busy) return;
    setError(null);
    setBusy(true);
    if (careFlushTimerRef.current !== null) {
      window.clearTimeout(careFlushTimerRef.current);
      careFlushTimerRef.current = null;
    }
    const petDelta = pendingPetsRef.current;
    const heartDelta = pendingHeartsRef.current;
    pendingPetsRef.current = 0;
    pendingHeartsRef.current = 0;

    try {
      const { state: updated, upgrade, newLevel } = await buyCareUpgrade(
        couple.id,
        upgradeId,
        petState,
        petDelta,
        heartDelta,
      );
      setPetState(updated);
      setLocalPetBump(0);
      setLocalHeartsBump(0);
      writeOfflineCache(cacheKey, updated);
      fireCozyConfetti();
      playCozyChime();
      showToast(`${upgrade.label} upgraded to Lv ${newLevel}!`);
      if (petDelta > 0) void trackWeeklyStat(couple.id, { cuddles: petDelta });
    } catch (err) {
      pendingPetsRef.current += petDelta;
      pendingHeartsRef.current += heartDelta;
      setError(formatError(err, 'Could not buy upgrade.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCollectAway = async () => {
    if (!petState || awayHearts <= 0 || busy) return;
    setError(null);
    setBusy(true);
    if (careFlushTimerRef.current !== null) {
      window.clearTimeout(careFlushTimerRef.current);
      careFlushTimerRef.current = null;
    }
    const petDelta = pendingPetsRef.current;
    const heartDelta = pendingHeartsRef.current;
    pendingPetsRef.current = 0;
    pendingHeartsRef.current = 0;
    const collected = awayHearts;

    try {
      const updated = await collectAwayHearts(
        couple.id,
        collected,
        petState,
        petDelta,
        heartDelta,
      );
      setPetState(updated);
      setLocalPetBump(0);
      setLocalHeartsBump(0);
      writeOfflineCache(cacheKey, updated);
      setNowMs(Date.now());
      fireCozyConfetti();
      showToast(`Collected +${formatHeartCount(collected)} hearts from Music Box!`);
      if (petDelta > 0) void trackWeeklyStat(couple.id, { cuddles: petDelta });
    } catch (err) {
      pendingPetsRef.current += petDelta;
      pendingHeartsRef.current += heartDelta;
      setError(formatError(err, 'Could not collect Music Box hearts.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectPlushie = (id: PlushieId) => {
    if (selectedPlushieId === id) return;
    setError(null);
    persistSelectedPlushie(id);
  };

  const handleStepPlushie = (delta: -1 | 1) => {
    const currentIdx = Math.max(
      0,
      PLUSHIE_ROSTER.findIndex((p) => p.id === selectedPlushieId),
    );
    const nextIdx = (currentIdx + delta + PLUSHIE_ROSTER.length) % PLUSHIE_ROSTER.length;
    handleSelectPlushie(PLUSHIE_ROSTER[nextIdx].id);
  };

  const handleToggleViewMode = () => {
    if (viewMode === 'group') {
      lastGroupTabRef.current = panelTab;
      setViewMode('closeup');
      setPanelTab('wardrobe');
    } else {
      setViewMode('group');
      setPanelTab(lastGroupTabRef.current);
    }
  };

  const handleEquipOutfit = async (outfitId: string) => {
    if (!petState) return;
    if (!petState.unlocked_outfits.includes(outfitId)) return;

    const featuredId = selectedPlushieId;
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
      const featuredId = selectedPlushieId;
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

  const featured = getPlushieInfo(selectedPlushieId);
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
  const displayedHearts = (petState.hearts_count ?? 0) + localHeartsBump;
  const tummyMap = useMemo(() => {
    const map = {} as Record<PlushieId, KidTummyInfo>;
    for (const kid of PLUSHIE_ROSTER) {
      map[kid.id] = getKidTummyInfo(petState.kid_fed_at, kid.id, nowMs);
    }
    return map;
  }, [petState.kid_fed_at, nowMs]);

  const tummyLevels = useMemo(() => {
    const map = {} as Record<PlushieId, 0 | 1 | 2 | 3>;
    for (const kid of PLUSHIE_ROSTER) {
      map[kid.id] = tummyMap[kid.id].level;
    }
    return map;
  }, [tummyMap]);

  const totalTummy = getTotalTummyBars(petState.kid_fed_at, nowMs);
  const hungryIds = getHungryPlushies(petState.kid_fed_at, nowMs);
  const selectedTummy = tummyMap[featured.id];
  const feedPlan = computeFeedPlan({
    foodCount: petState.food_count,
    kidFedAt: petState.kid_fed_at,
    nowMs,
  });
  const canClaimTreatBasket = petState.last_treat_basket_date !== todayDate;
  const plannedCount = feedPlan.kidsToFeed.length;
  const plannedHearts = careStats.heartsPerSnack * plannedCount;

  const isCloseup = viewMode === 'closeup';
  const feedDisabled = isCloseup
    ? busy || selectedTummy.isFull || petState.food_count <= 0
    : busy || feedPlan.allAlreadyFed || petState.food_count <= 0;
  const feedIsWellFedState = isCloseup ? selectedTummy.isFull : feedPlan.allAlreadyFed;
  const feedBtnContent = isCloseup ? (
    selectedTummy.isFull ? (
      <span>{featured.name} is full! (3/3)</span>
    ) : petState.food_count <= 0 ? (
      <span>No cookies left for {featured.name}</span>
    ) : (
      <span className="inline-icon" style={{ gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
        <span>Feed {featured.name} ({selectedTummy.level}→{selectedTummy.level + 1}/3 · 1</span>
        <Cookie size={14} strokeWidth={2.2} aria-hidden="true" />
        <span>· +{formatHeartCount(careStats.heartsPerSnack)}</span>
        <Heart size={13} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
        <span>)</span>
      </span>
    )
  ) : feedPlan.allAlreadyFed ? (
    <span>All 10 kids are full! ({totalTummy.current}/{totalTummy.max})</span>
  ) : petState.food_count <= 0 ? (
    <span>No cookies left — claim basket or post!</span>
  ) : (
    <span className="inline-icon" style={{ gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
      <span>
        {plannedCount === PLUSHIE_ROSTER.length
          ? 'Feed All 10'
          : `Feed ${plannedCount} ${plannedCount === 1 ? 'Kid' : 'Kids'}`}{' '}
        (+1 bar · {plannedCount}
      </span>
      <Cookie size={14} strokeWidth={2.2} aria-hidden="true" />
      <span>· +{formatHeartCount(plannedHearts)}</span>
      <Heart size={13} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
      <span>)</span>
    </span>
  );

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
        <div className="card-header" style={{ alignItems: 'center', gap: 8 }}>
          <div className="currency-pills">
            <span className="currency-pill hearts">
              <Heart size={13} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
              <span>{formatHeartCount(displayedHearts)}</span>
              {careStats.passiveHeartsPerMin > 0 && (
                <span className="currency-rate">+{careStats.passiveHeartsPerMin}/m</span>
              )}
            </span>
            <span className="currency-pill snacks">
              <Cookie size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>{petState.food_count}</span>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="room-view-toggle"
              onClick={handleToggleViewMode}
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
          heartsPerTap={careStats.heartsPerTap}
          heartsPerCuddleBubble={careStats.heartsPerCuddleBubble}
          heartsPerSnack={careStats.heartsPerSnack}
          hasSnacks={petState.food_count > 0}
          hungryIds={hungryIds}
          tummyLevels={tummyLevels}
          selectedTummy={selectedTummy}
          onStepPlushie={handleStepPlushie}
          onCareInteract={handleCareInteract}
        />

        {canClaimTreatBasket && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            className="treat-basket-btn"
            disabled={busy}
            onClick={() => void handleClaimTreatBasket()}
          >
            <span className="inline-icon">
              <Gift size={15} strokeWidth={2.2} aria-hidden="true" />
              <span>Daily Treat Basket</span>
            </span>
            <span className="inline-icon" style={{ gap: 4 }}>
              <span>Claim +{DAILY_TREAT_BASKET_AMOUNT}</span>
              <Cookie size={14} strokeWidth={2.2} aria-hidden="true" />
            </span>
          </motion.button>
        )}

        {awayHearts > 0 && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.985 }}
            className="away-collect-btn"
            disabled={busy}
            onClick={() => void handleCollectAway()}
          >
            <span className="inline-icon">
              <Music size={15} strokeWidth={2.2} aria-hidden="true" />
              <span>Collect +{formatHeartCount(awayHearts)} hearts from Music Box</span>
            </span>
            <Heart size={14} fill="currentColor" strokeWidth={2} aria-hidden="true" />
          </motion.button>
        )}

        <button
          type="button"
          className={`btn btn-full ${feedIsWellFedState ? 'btn-well-fed' : 'btn-primary'}`}
          disabled={feedDisabled}
          onClick={() => void handleFeed(isCloseup ? featured.id : undefined)}
        >
          {feedIsWellFedState ? (
            <Check size={17} strokeWidth={2.4} aria-hidden="true" />
          ) : (
            <Cookie size={17} strokeWidth={2.1} aria-hidden="true" />
          )}
          {feedBtnContent}
        </button>

        <div className="pet-stats-row">
          <span>Tummies: <strong>{totalTummy.current}/{totalTummy.max}</strong></span>
          <span>Cuddles: <strong>{(petState.total_pets ?? 0) + localPetBump}×</strong></span>
          <span>Outfits: <strong>{unlockedSet.size}/{PET_OUTFITS.length}</strong></span>
        </div>
      </section>

      <GlidingTabs
        layoutId="pets-panel-tabs"
        ariaLabel="Plushie room panels"
        value={panelTab}
        onChange={setPanelTab}
        columns={4}
        options={[
          { value: 'upgrades', label: 'Upgrades' },
          { value: 'wardrobe', label: 'Wardrobe' },
          { value: 'decor', label: 'Decor' },
          { value: 'streak', label: 'Stats' },
        ]}
      />

      {panelTab === 'upgrades' && (
        <section className="card">
          <div className="care-rate-strip">
            <span>Tap: <strong>+{formatHeartCount(careStats.heartsPerTap)}</strong></span>
            <span>Bubble: <strong>+{formatHeartCount(careStats.heartsPerCuddleBubble)}</strong></span>
            <span>Away: <strong>+{careStats.passiveHeartsPerMin}/m</strong></span>
          </div>

          <div className="upgrade-list">
            {CARE_UPGRADES.map((item) => {
              const level = getCareUpgradeLevel(petState.care_upgrades, item.id);
              const isMax = level >= item.maxLevel;
              const cost = getCareUpgradeCost(item.id, level);
              const canAfford = !isMax && displayedHearts >= cost;

              return (
                <div key={item.id} className="upgrade-row">
                  <span className="upgrade-icon" aria-hidden="true">
                    <UpgradeGlyph id={item.id} />
                  </span>
                  <div className="upgrade-meta">
                    <div className="upgrade-title-row">
                      <span className="upgrade-title">{item.label}</span>
                      <span className="upgrade-level">Lv {level}</span>
                    </div>
                    <div className="upgrade-sub">{item.effectLabel}</div>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={canAfford ? { scale: 0.94 } : undefined}
                    className={`upgrade-buy-btn ${isMax ? 'maxed' : canAfford ? 'ready' : ''}`}
                    disabled={busy || !canAfford}
                    onClick={() => void handleBuyUpgrade(item.id)}
                  >
                    {isMax ? (
                      <span>Max</span>
                    ) : (
                      <>
                        <Heart size={11} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
                        <span>{formatHeartCount(cost)}</span>
                      </>
                    )}
                  </motion.button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {panelTab === 'wardrobe' && (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{featured.name}&apos;s Wardrobe</h2>
              <p className="card-desc">
                {featured.species} · Wearing {currentOutfit.label}
              </p>
            </div>
            <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
              <Cookie size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>{petState.food_count}</span>
            </span>
          </div>

          <div className="plushie-strip" role="listbox" aria-label="Select a plushie kid">
            {PLUSHIE_ROSTER.map((kid) => {
              const active = kid.id === featured.id;
              const kidOutfit = getPlushieOutfit(petState, kid.id);
              const lvl = tummyMap[kid.id].level;
              return (
                <motion.button
                  key={kid.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  whileTap={{ scale: 0.94 }}
                  className={`plushie-tile strip-item ${active ? 'active' : ''}`}
                  onClick={() => handleSelectPlushie(kid.id)}
                >
                  <PlushieArt
                    id={kid.id}
                    size={42}
                    sleeping={moodInfo.mood === 'napping'}
                    outfitId={kidOutfit}
                  />
                  <span className="plushie-name">{kid.name}</span>
                  <span className="strip-tummy-dots" aria-label={`Tummy ${lvl} of 3`}>
                    {[1, 2, 3].map((dot) => (
                      <span
                        key={dot}
                        className={`strip-tummy-dot ${
                          dot <= lvl ? (lvl === 3 ? 'full' : lvl === 2 ? 'mid' : 'low') : ''
                        }`}
                      />
                    ))}
                  </span>
                </motion.button>
              );
            })}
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
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 22 }}>
                    {unlocked || item.unlock.kind === 'shop' ? (
                      <OutfitGlyph id={item.id} />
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
                        <DecorGlyph id={item.id} />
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
        <>
          <WeeklyCompetitionCard
            couple={couple}
            profile={profile}
            partner={partner}
            localPendingCuddles={localPetBump}
          />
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
        </>
      )}
    </>
  );
}
