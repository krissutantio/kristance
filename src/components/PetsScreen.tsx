import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Armchair,
  BookOpen,
  Camera,
  Cat,
  Check,
  ChefHat,
  Coffee,
  Columns2,
  Cookie,
  Crown,
  CupSoda,
  Disc3,
  Flag,
  Flame,
  Flower2,
  Gift,
  Glasses,
  Headphones,
  Heart,
  ImagePlus,
  Layers,
  Leaf,
  Lock,
  Moon,
  Music,
  Palette,
  PartyPopper,
  Ribbon,
  Shirt,
  Smile,
  Snowflake,
  Sofa,
  Sparkles,
  Sprout,
  Star,
  Sun,
  Trash2,
  Trophy,
  Users,
  WandSparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { loadDecryptedMediaBlob } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { useResumeRefresh } from '../lib/useResumeRefresh';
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
  removeShelfPolaroidPhoto,
  savePlushieRoomSpot,
  selectRoomTheme,
  toggleRoomDecorItem,
  updatePetLook,
  uploadShelfPolaroidPhoto,
} from '../lib/petApi';
import {
  CARE_UPGRADES,
  DAILY_TREAT_BASKET_AMOUNT,
  PET_OUTFITS,
  PLUSHIE_ROSTER,
  ROOM_DECOR_ITEMS,
  ROOM_LOG_KEY,
  ROOM_THEMES,
  appendRoomActivityLog,
  computeAwayHearts,
  computeCareStats,
  computeFeedPlan,
  computePetMood,
  formatHeartCount,
  formatRoomLogAge,
  getCareUpgradeCost,
  getCareUpgradeLevel,
  getHungryPlushies,
  getKidTummyInfo,
  getOutfitInfo,
  getPlushieInfo,
  getPlushieOutfit,
  getRoomThemeInfo,
  getTotalTummyBars,
  parseRoomActivityLog,
  parseShelfPolaroidMeta,
  parseSyncedRoomSpots,
  type CareUpgradeId,
  type KidTummyInfo,
  type PlushieId,
  type RoomDecorId,
  type RoomThemeId,
} from '../lib/petLogic';
import { generateAwayStory, type WindowWeatherMood } from '../lib/plushieRoom';
import { formatError, supabase, type Couple, type PetStateRow, type Profile } from '../lib/supabase';
import { useLiveCoupleDate, useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { computeCountdownParts } from '../lib/visitOotd';
import { fetchCurrentWeather } from '../lib/weather';
import { computeHeadToHead, emptyWeeklyCounts, getUtcWeekKey } from '../lib/weeklyStats';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { PlushieArt } from './PlushieArt';
import { PlushieGroupPhotoModal } from './PlushieGroupPhotoModal';
import { PlushieRoomScene, type CareInteractKind } from './PlushieRoomScene';
import { Portal } from './Portal';
import { playCozyChime, playCozyPop } from '../lib/cozyAudio';
import { fetchCoupleWeeklyStats, trackWeeklyStat } from '../lib/weeklyStatsApi';
import { GlidingTabs } from './GlidingTabs';

interface PetsScreenProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  aesKey: CryptoKey;
}

type PetsPanelTab = 'upgrades' | 'wardrobe' | 'decor';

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
    case 'sprout':
      return <Sprout {...props} />;
    case 'bandana':
      return <Shirt {...props} />;
    case 'round_glasses':
      return <Glasses {...props} />;
    case 'ribbon_bow':
      return <Ribbon {...props} />;
    case 'heart_shades':
      return <Heart {...props} />;
    case 'earmuffs':
      return <Headphones {...props} />;
    case 'frog_hat':
      return <Smile {...props} />;
    case 'cat_beanie':
      return <Cat {...props} />;
    case 'sailor_collar':
      return <Anchor {...props} />;
    case 'boba_buddy':
      return <CupSoda {...props} />;
    case 'cowboy_hat':
      return <Star {...props} />;
    case 'straw_hat':
      return <Sun {...props} />;
    case 'witch_hat':
      return <WandSparkles {...props} />;
    case 'angel_halo':
      return <Sparkles {...props} />;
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
    case 'window_curtains':
      return <Columns2 {...props} />;
    case 'wall_garland':
      return <Flag {...props} />;
    case 'hanging_ivy':
      return <Leaf {...props} />;
    case 'moon_lamp':
      return <Moon {...props} />;
    case 'floor_pillows':
      return <Sofa {...props} />;
    case 'cookie_jar':
      return <Cookie {...props} />;
    case 'beanbag':
      return <Armchair {...props} />;
    case 'mini_fireplace':
      return <Flame {...props} />;
  }
}

export function PetsScreen({ couple, profile, partner, aesKey }: PetsScreenProps) {
  const cacheKey = `pet_state:${couple.id}`;
  const liveMyTz = useLiveDeviceTimezone();
  const todayDate = useLiveCoupleDate(liveMyTz, partner?.timezone);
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
  const [groupPhotoOpen, setGroupPhotoOpen] = useState(false);
  const [shelfPhotoDataUrl, setShelfPhotoDataUrl] = useState<string | null>(null);
  const [shelfPhotoBusy, setShelfPhotoBusy] = useState(false);
  const [shelfPhotoSheetOpen, setShelfPhotoSheetOpen] = useState(false);
  const shelfInputRef = useRef<HTMLInputElement | null>(null);
  const [panelTab, setPanelTab] = useState<PetsPanelTab>('upgrades');
  const [feedBurstKey, setFeedBurstKey] = useState(0);
  const [lastFedPlushieId, setLastFedPlushieId] = useState<PlushieId | 'all' | null>(null);
  const [localPetBump, setLocalPetBump] = useState(0);
  const [localHeartsBump, setLocalHeartsBump] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [windowWeather, setWindowWeather] = useState<WindowWeatherMood>(null);
  const [weeklyLeaderName, setWeeklyLeaderName] = useState<string | null>(null);
  const [awayStoryDismissed, setAwayStoryDismissed] = useState(false);
  const [footprintsExpanded, setFootprintsExpanded] = useState(false);

  // Pull Open-Meteo sky mood for the room window (zero GPS — reuses saved city)
  useEffect(() => {
    let active = true;
    const lat = typeof partner?.weather_lat === 'number' ? partner.weather_lat : profile.weather_lat;
    const lon = typeof partner?.weather_lon === 'number' ? partner.weather_lon : profile.weather_lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      setWindowWeather(null);
      return;
    }
    void fetchCurrentWeather(lat, lon)
      .then((res) => {
        if (!active || !res) return;
        const code = res.weatherCode;
        if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
          setWindowWeather('snow');
        } else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
          setWindowWeather('rain');
        } else {
          setWindowWeather('clear');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [partner?.weather_lat, partner?.weather_lon, profile.weather_lat, profile.weather_lon]);

  // Pull current week's Cozy Cup leader for the in-room golden trophy
  useEffect(() => {
    if (!supabase || !partner) return;
    let active = true;
    void fetchCoupleWeeklyStats(couple.id)
      .then((rows) => {
        if (!active) return;
        const wk = getUtcWeekKey();
        const myRow = rows.find((r) => r.week_key === wk && r.user_id === profile.id);
        const partnerRow = rows.find((r) => r.week_key === wk && r.user_id === partner.id);
        const h2h = computeHeadToHead(myRow ?? emptyWeeklyCounts(), partnerRow ?? emptyWeeklyCounts());
        if (h2h.leader === 'me') setWeeklyLeaderName(profile.display_name);
        else if (h2h.leader === 'partner') setWeeklyLeaderName(partner.display_name);
        else setWeeklyLeaderName(null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [couple.id, profile.id, profile.display_name, partner]);

  const pendingPetsRef = useRef(0);
  const pendingHeartsRef = useRef(0);
  const careFlushTimerRef = useRef<number | null>(null);
  const lastTapSoundRef = useRef(0);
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

  // Compute tummy state BEFORE any early returns (React Rules of Hooks)
  const tummyMap = useMemo(() => {
    const map = {} as Record<PlushieId, KidTummyInfo>;
    for (const kid of PLUSHIE_ROSTER) {
      map[kid.id] = getKidTummyInfo(petState?.kid_fed_at ?? null, kid.id, nowMs);
    }
    return map;
  }, [petState?.kid_fed_at, nowMs]);

  const tummyLevels = useMemo(() => {
    const map = {} as Record<PlushieId, 0 | 1 | 2 | 3>;
    for (const kid of PLUSHIE_ROSTER) {
      map[kid.id] = tummyMap[kid.id].level;
    }
    return map;
  }, [tummyMap]);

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

  const refreshPetState = useCallback(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    void ensurePetState(couple.id)
      .then((row) => {
        setPetState(row);
        writeOfflineCache(cacheKey, row);
      })
      .catch(() => {});
  }, [couple.id, cacheKey]);

  useResumeRefresh(refreshPetState);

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
        if (petDelta > 0) void trackWeeklyStat(couple.id, { cuddles: petDelta });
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
        [liveMyTz, partner?.timezone],
      );
      setPetState(updated);
      setLocalPetBump(0);
      setLocalHeartsBump(0);
      writeOfflineCache(cacheKey, updated);
      setLastFedPlushieId(targetKidId ?? 'all');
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
        [liveMyTz, partner?.timezone],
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
    const nowTap = Date.now();
    if (kind === 'cuddle_bubble' || nowTap - lastTapSoundRef.current > 180) {
      lastTapSoundRef.current = nowTap;
      playCozyPop();
    }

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
      [ROOM_LOG_KEY]: JSON.stringify(
        appendRoomActivityLog(parseRoomActivityLog(petState.plushie_outfits), {
          actor: profile.display_name,
          text:
            outfitId === 'none'
              ? `undressed ${getPlushieInfo(featuredId).name}`
              : `dressed ${getPlushieInfo(featuredId).name} in ${getOutfitInfo(outfitId).label}`,
          at: new Date().toISOString(),
        }),
      ),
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
    if (careFlushTimerRef.current !== null) window.clearTimeout(careFlushTimerRef.current);
    const pendingPets = pendingPetsRef.current;
    const pendingHearts = pendingHeartsRef.current;
    try {
      const { state: bought, outfit } = await buyPetOutfit(
        couple.id,
        outfitId,
        petState,
        pendingPets,
        pendingHearts,
      );
      pendingPetsRef.current = 0;
      pendingHeartsRef.current = 0;
      setLocalPetBump(0);
      setLocalHeartsBump(0);
      if (pendingPets > 0) void trackWeeklyStat(couple.id, { cuddles: pendingPets });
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
      playCozyChime();
      fireCozyConfetti();
      showToast(`Unlocked & equipped ${outfit.label} on ${getPlushieInfo(featuredId).name}!`);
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
        if (careFlushTimerRef.current !== null) window.clearTimeout(careFlushTimerRef.current);
        const pendingPets = pendingPetsRef.current;
        const { state: updated, theme } = await buyRoomTheme(
          couple.id,
          themeId,
          petState,
          pendingPets,
          pendingHeartsRef.current,
        );
        pendingPetsRef.current = 0;
        pendingHeartsRef.current = 0;
        if (pendingPets > 0) void trackWeeklyStat(couple.id, { cuddles: pendingPets });
        setLocalPetBump(0);
        setLocalHeartsBump(0);
        setPetState(updated);
        writeOfflineCache(cacheKey, updated);
        playCozyChime();
        fireCozyConfetti();
        showToast(`Unlocked & moved into ${theme.label}!`);
      }
    } catch (err) {
      setError(formatError(err, 'Could not update room theme.'));
    } finally {
      setBusy(false);
    }
  };

  const shelfPolaroidMeta = useMemo(
    () => parseShelfPolaroidMeta(petState?.plushie_outfits),
    [petState?.plushie_outfits],
  );

  // Decrypt custom Polaroid Shelf photo to a Data URL so both live SVG and exported Group Photo PNG share it
  useEffect(() => {
    let active = true;
    if (!shelfPolaroidMeta) {
      setShelfPhotoDataUrl(null);
      return;
    }

    void loadDecryptedMediaBlob({
      storagePath: shelfPolaroidMeta.path,
      iv: shelfPolaroidMeta.iv,
      mimeType: shelfPolaroidMeta.mime,
      aesKey,
    })
      .then(({ blob }) => {
        if (!active) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (active && typeof reader.result === 'string') {
            setShelfPhotoDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        if (active) setShelfPhotoDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [shelfPolaroidMeta, aesKey]);

  const handleShelfPhotoPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !petState || shelfPhotoBusy) return;

    setError(null);
    setShelfPhotoBusy(true);
    try {
      const { state: updated } = await uploadShelfPolaroidPhoto({
        coupleId: couple.id,
        file,
        aesKey,
        current: petState,
      });
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
      playCozyChime();
      showToast('Custom Polaroid placed on your shelf!');
    } catch (err) {
      setError(formatError(err, 'Could not upload shelf Polaroid.'));
    } finally {
      setShelfPhotoBusy(false);
    }
  };

  const handleRemoveShelfPhoto = async () => {
    if (!petState || shelfPhotoBusy) return;
    setError(null);
    setShelfPhotoBusy(true);
    try {
      const updated = await removeShelfPolaroidPhoto({
        coupleId: couple.id,
        current: petState,
      });
      setPetState(updated);
      writeOfflineCache(cacheKey, updated);
      setShelfPhotoDataUrl(null);
      setShelfPhotoSheetOpen(false);
      showToast('Cleared custom shelf Polaroid.');
    } catch (err) {
      setError(formatError(err, 'Could not remove shelf Polaroid.'));
    } finally {
      setShelfPhotoBusy(false);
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
        if (careFlushTimerRef.current !== null) window.clearTimeout(careFlushTimerRef.current);
        const pendingPets = pendingPetsRef.current;
        const { state: updated, decor } = await buyRoomDecor(
          couple.id,
          decorId,
          petState,
          pendingPets,
          pendingHeartsRef.current,
        );
        pendingPetsRef.current = 0;
        pendingHeartsRef.current = 0;
        if (pendingPets > 0) void trackWeeklyStat(couple.id, { cuddles: pendingPets });
        setLocalPetBump(0);
        setLocalHeartsBump(0);
        setPetState(updated);
        writeOfflineCache(cacheKey, updated);
        playCozyChime();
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
      <section className="card pet-stage-card" aria-busy="true" aria-label="Loading plushie room">
        <div className="card-header" style={{ alignItems: 'center', gap: 8 }}>
          <div className="currency-pills">
            <span className="pet-skel-pill" />
            <span className="pet-skel-pill" />
          </div>
          <span className="pet-skel-pill wide" />
        </div>
        <div className="pet-skel-room" />
        <div className="pet-skel-btn" />
      </section>
    );
  }

  if (!petState) {
    return (
      <section className="card pet-stage-card">
        <h2 className="card-title">Plushie room resting offline</h2>
        {error && (
          <div className="notice notice-danger" role="alert">
            {error}
          </div>
        )}
        <p className="card-desc">
          Reconnect to Wi-Fi or cellular once so your plushie room can save to this iPhone for offline visits.
        </p>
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

  const visitCountdown = couple.next_visit_at
    ? computeCountdownParts(couple.next_visit_at, nowMs)
    : null;
  const visitDays =
    visitCountdown && !visitCountdown.isPast ? visitCountdown.days : null;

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
        <span>Feed {featured.name} · 1</span>
        <Cookie size={14} strokeWidth={2.2} aria-hidden="true" />
        <span>· +{formatHeartCount(careStats.heartsPerSnack)}</span>
        <Heart size={13} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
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
        · {plannedCount}
      </span>
      <Cookie size={14} strokeWidth={2.2} aria-hidden="true" />
      <span>· +{formatHeartCount(plannedHearts)}</span>
      <Heart size={13} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
    </span>
  );

  const syncedSpots = useMemo(
    () => parseSyncedRoomSpots(petState?.plushie_outfits, nowMs),
    [petState?.plushie_outfits, nowMs],
  );
  const roomLog = useMemo(
    () => parseRoomActivityLog(petState?.plushie_outfits),
    [petState?.plushie_outfits],
  );
  const awayStory = useMemo(() => {
    if (!petState || moodInfo.mood === 'napping') return null;
    const lastMs = Date.parse(petState.last_activity_at || '');
    const awayMinutes = Number.isFinite(lastMs) ? (nowMs - lastMs) / 60_000 : 99;
    if (awayMinutes < 20) return null;
    return generateAwayStory({
      coupleId: couple.id,
      dateSeed: `${todayDate}:${new Date(nowMs).getHours()}`,
      activeDecor: petState.room_decor ?? ['fairy_lights', 'cozy_rug'],
      partnerCity: partner?.weather_city ?? profile.weather_city,
      weatherMood: windowWeather,
    });
  }, [petState, moodInfo.mood, nowMs, couple.id, todayDate, partner?.weather_city, profile.weather_city, windowWeather]);

  const openShelfPhotoPicker = () => {
    if (!shelfInputRef.current) return;
    shelfInputRef.current.value = '';
    shelfInputRef.current.click();
  };

  return (
    <>
      {/* Always mounted outside conditional sub-tabs so Shelf Polaroid upload works from anywhere */}
      <input
        ref={shelfInputRef}
        type="file"
        accept="image/*"
        className="sr-only-file-input"
        onChange={(e) => void handleShelfPhotoPick(e)}
      />

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}
      <Portal>
        <AnimatePresence>
          {toast && (
            <div className="floating-toast-wrap" role="status" aria-live="polite">
              <motion.div
                className="floating-toast"
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                <span>{toast}</span>
                <button
                  type="button"
                  className="toast-close"
                  aria-label="Dismiss"
                  onClick={() => setToast(null)}
                >
                  <X size={16} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </Portal>

      <section className="card pet-stage-card">
        <div className="card-header pet-stage-header">
          <div className="currency-pills">
            <span className="currency-pill hearts">
              <Heart size={13} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
              <span>{formatHeartCount(displayedHearts)}</span>
            </span>
            <span className="currency-pill snacks">
              <Cookie size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>{petState.food_count}</span>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="room-camera-btn"
              aria-label="Take 10-kid group photo"
              onClick={() => setGroupPhotoOpen(true)}
            >
              <Camera size={15} strokeWidth={2.2} aria-hidden="true" />
            </button>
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

        {awayStory && !awayStoryDismissed && (
          <button
            type="button"
            className="room-away-story"
            onClick={() => setAwayStoryDismissed(true)}
          >
            <Sparkles size={13} strokeWidth={2.2} aria-hidden="true" />
            <span>{awayStory}</span>
          </button>
        )}

        <PlushieRoomScene
          petState={petState}
          mood={moodInfo.mood}
          packingStage={moodInfo.packingStage}
          viewMode={viewMode}
          selectedId={featured.id}
          feedBurstKey={feedBurstKey}
          lastFedPlushieId={lastFedPlushieId}
          heartsPerTap={careStats.heartsPerTap}
          heartsPerCuddleBubble={careStats.heartsPerCuddleBubble}
          heartsPerSnack={careStats.heartsPerSnack}
          hasSnacks={petState.food_count > 0}
          hungryIds={hungryIds}
          tummyLevels={tummyLevels}
          selectedTummy={selectedTummy}
          partnerName={partner?.display_name}
          visitDays={visitDays}
          shelfPhotoUrl={shelfPhotoDataUrl}
          syncedSpots={syncedSpots}
          windowWeather={windowWeather}
          weeklyLeaderName={weeklyLeaderName}
          onOpenShelfPolaroid={() => setShelfPhotoSheetOpen(true)}
          onDropSpotPlaced={({ id, x, y, zone, zoneLabel }) => {
            if (!petState) return;
            void savePlushieRoomSpot({
              coupleId: couple.id,
              current: petState,
              plushieId: id,
              spot: {
                x,
                y,
                zone,
                by: profile.display_name,
                at: new Date().toISOString(),
              },
              actorName: profile.display_name,
              zoneLabel,
            })
              .then((updated) => {
                setPetState(updated);
                writeOfflineCache(cacheKey, updated);
              })
              .catch(() => {});
          }}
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
          <span>Cuddles: <strong>{(petState.total_pets ?? 0) + localPetBump}</strong></span>
          <span>Outfits: <strong>{unlockedSet.size}/{PET_OUTFITS.length}</strong></span>
        </div>

        {roomLog.length > 0 && (
          <div className="room-footprints-wrap">
            <button
              type="button"
              className="room-footprints-strip"
              aria-expanded={footprintsExpanded}
              onClick={() => setFootprintsExpanded((v) => !v)}
            >
              <span className="room-footprints-text">
                <strong>{roomLog[0].actor}</strong> {roomLog[0].text}
              </span>
              <span className="room-footprints-age">
                {formatRoomLogAge(roomLog[0].at, nowMs)}
              </span>
            </button>
            {footprintsExpanded && roomLog.length > 1 && (
              <div className="room-footprints-list">
                {roomLog.slice(1, 5).map((entry, idx) => (
                  <div key={`${entry.at}-${idx}`} className="room-footprints-item">
                    <span>
                      <strong>{entry.actor}</strong> {entry.text}
                    </span>
                    <span className="room-footprints-age">
                      {formatRoomLogAge(entry.at, nowMs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <GlidingTabs
        layoutId="pets-panel-tabs"
        ariaLabel="Plushie room panels"
        value={panelTab}
        onChange={setPanelTab}
        columns={3}
        options={[
          { value: 'upgrades', label: 'Upgrades' },
          { value: 'wardrobe', label: 'Wardrobe' },
          { value: 'decor', label: 'Decor' },
        ]}
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={panelTab}
          initial={{ opacity: 0.85 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0.85 }}
          transition={{ duration: 0.14 }}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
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
            <div className="currency-header-pair">
              <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                <Heart size={12} fill="currentColor" strokeWidth={2.2} style={{ color: 'var(--primary)' }} aria-hidden="true" />
                <span>{formatHeartCount(displayedHearts)}</span>
              </span>
              <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                <Cookie size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>{petState.food_count}</span>
              </span>
            </div>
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
              const isHeartItem = item.unlock.kind === 'shop' && item.unlock.currency === 'hearts';
              const canBuy =
                item.unlock.kind === 'shop' &&
                !unlocked &&
                (isHeartItem
                  ? displayedHearts >= item.unlock.cost
                  : petState.food_count >= item.unlock.cost);

              let subContent = <span>Unlocked</span>;
              if (equipped) {
                subContent = <span>Equipped</span>;
              } else if (!unlocked) {
                if (item.unlock.kind === 'shop') {
                  subContent = isHeartItem ? (
                    <>
                      <Heart size={11} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
                      <span>{formatHeartCount(item.unlock.cost)}</span>
                    </>
                  ) : (
                    <>
                      <Cookie size={11} strokeWidth={2.2} aria-hidden="true" />
                      <span>{item.unlock.cost}</span>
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
                  className={`wardrobe-chip ${equipped ? 'active' : ''} ${canBuy ? (isHeartItem ? 'shop-buy-heart' : 'shop-buy') : ''} ${!unlocked && !canBuy ? 'locked' : ''}`}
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
              <div className="currency-header-pair">
                <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                  <Heart size={12} fill="currentColor" strokeWidth={2.2} style={{ color: 'var(--primary)' }} aria-hidden="true" />
                  <span>{formatHeartCount(displayedHearts)}</span>
                </span>
                <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                  <Cookie size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>{petState.food_count}</span>
                </span>
              </div>
            </div>

            <div className="wardrobe-grid">
              {ROOM_THEMES.map((theme) => {
                const unlocked = unlockedThemesSet.has(theme.id);
                const active = currentTheme.id === theme.id;
                const isHeartTheme = theme.currency === 'hearts';
                const canBuy =
                  !unlocked &&
                  (isHeartTheme
                    ? displayedHearts >= theme.cost
                    : petState.food_count >= theme.cost);

                return (
                  <motion.button
                    key={theme.id}
                    type="button"
                    whileTap={unlocked || canBuy ? { scale: 0.96 } : undefined}
                    className={`wardrobe-chip ${active ? 'active' : ''} ${canBuy ? (isHeartTheme ? 'shop-buy-heart' : 'shop-buy') : ''} ${!unlocked && !canBuy ? 'locked' : ''}`}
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
                        ) : isHeartTheme ? (
                          <>
                            <Heart size={11} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
                            <span>{formatHeartCount(theme.cost)}</span>
                          </>
                        ) : (
                          <>
                            <Cookie size={11} strokeWidth={2.2} aria-hidden="true" />
                            <span>{theme.cost}</span>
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
                <p className="card-desc">Unlock with Hearts or Snacks and toggle props anytime.</p>
              </div>
              <div className="currency-header-pair">
                <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                  <Heart size={12} fill="currentColor" strokeWidth={2.2} style={{ color: 'var(--primary)' }} aria-hidden="true" />
                  <span>{formatHeartCount(displayedHearts)}</span>
                </span>
                <span className="badge badge-soft inline-icon" style={{ gap: 4 }}>
                  <Cookie size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>{petState.food_count}</span>
                </span>
              </div>
            </div>

            <div className="wardrobe-grid">
              {ROOM_DECOR_ITEMS.map((item) => {
                const unlocked = unlockedDecorSet.has(item.id);
                const isOn = activeDecorSet.has(item.id);
                const isHeartDecor = item.currency === 'hearts';
                const canBuy =
                  !unlocked &&
                  (isHeartDecor
                    ? displayedHearts >= item.cost
                    : petState.food_count >= item.cost);

                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={unlocked || canBuy ? { scale: 0.96 } : undefined}
                    className={`wardrobe-chip ${unlocked && isOn ? 'active' : ''} ${canBuy ? (isHeartDecor ? 'shop-buy-heart' : 'shop-buy') : ''} ${!unlocked && !canBuy ? 'locked' : ''}`}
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
                        ) : isHeartDecor ? (
                          <>
                            <Heart size={11} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
                            <span>{formatHeartCount(item.cost)}</span>
                          </>
                        ) : (
                          <>
                            <Cookie size={11} strokeWidth={2.2} aria-hidden="true" />
                            <span>{item.cost}</span>
                          </>
                        )}
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {unlockedDecorSet.has('bookshelf') && (
              <div className="shelf-photo-row">
                <button
                  type="button"
                  className="shelf-photo-thumb"
                  aria-label="Preview shelf Polaroid"
                  onClick={() =>
                    shelfPhotoDataUrl
                      ? setShelfPhotoSheetOpen(true)
                      : openShelfPhotoPicker()
                  }
                >
                  {shelfPhotoDataUrl ? (
                    <img src={shelfPhotoDataUrl} alt="Custom shelf Polaroid" />
                  ) : (
                    <ImagePlus size={16} strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
                <div className="shelf-photo-meta">
                  <strong>Polaroid Shelf Photo</strong>
                  <span>
                    {shelfPhotoDataUrl
                      ? 'Encrypted & synced on both phones'
                      : 'Add a tiny photo to hang on your wall'}
                  </span>
                </div>
                <div className="shelf-photo-actions">
                  <button
                    type="button"
                    className="map-action-pill"
                    disabled={shelfPhotoBusy}
                    onClick={openShelfPhotoPicker}
                  >
                    <span>{shelfPhotoBusy ? '...' : shelfPhotoDataUrl ? 'Swap' : 'Add'}</span>
                  </button>
                  {shelfPhotoDataUrl && (
                    <button
                      type="button"
                      className="map-delete-link"
                      aria-label="Remove shelf Polaroid"
                      disabled={shelfPhotoBusy}
                      onClick={() => void handleRemoveShelfPhoto()}
                    >
                      <Trash2 size={14} strokeWidth={2.1} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      )}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {groupPhotoOpen && (
          <PlushieGroupPhotoModal
            petState={petState}
            profile={profile}
            partner={partner}
            sleeping={moodInfo.mood === 'napping'}
            packingStage={moodInfo.packingStage}
            shelfPhotoUrl={shelfPhotoDataUrl}
            onClose={() => setGroupPhotoOpen(false)}
            onSaved={(msg) => showToast(msg)}
          />
        )}
        {shelfPhotoSheetOpen && (
          <IosSheet
            ariaLabel="Shelf Polaroid photo"
            onClose={() => setShelfPhotoSheetOpen(false)}
            header={
              <ModalHeader
                title="Shelf Polaroid"
                subtitle="Encrypted & synced on your wall"
                leftLabel="Done"
                leftIcon="close"
                onLeftClick={() => setShelfPhotoSheetOpen(false)}
              />
            }
          >
            <div className="group-photo-polaroid">
              <div className="shelf-photo-preview-frame">
                {shelfPhotoDataUrl ? (
                  <img src={shelfPhotoDataUrl} alt="Custom shelf Polaroid" />
                ) : (
                  <div className="shelf-photo-empty">
                    <ImagePlus size={28} strokeWidth={1.8} aria-hidden="true" />
                    <span>Pick any favorite photo to display on your plushie room shelf.</span>
                  </div>
                )}
              </div>
              <div className="group-photo-chin">
                <div className="group-photo-caption">On our Polaroid Shelf</div>
              </div>
            </div>

            <section className="card" style={{ gap: 10 }}>
              {error && (
                <div className="notice notice-danger" role="alert">
                  {error}
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={shelfPhotoBusy}
                onClick={openShelfPhotoPicker}
              >
                <ImagePlus size={16} strokeWidth={2.2} aria-hidden="true" />
                <span>
                  {shelfPhotoBusy
                    ? 'Encrypting...'
                    : shelfPhotoDataUrl
                      ? 'Choose Different Photo'
                      : 'Choose Photo'}
                </span>
              </button>
              {shelfPhotoDataUrl && (
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={shelfPhotoBusy}
                  onClick={() => void handleRemoveShelfPhoto()}
                >
                  <Trash2 size={15} strokeWidth={2.1} aria-hidden="true" />
                  <span>Remove from Shelf</span>
                </button>
              )}
            </section>
          </IosSheet>
        )}
      </AnimatePresence>
    </>
  );
}
