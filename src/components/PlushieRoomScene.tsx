import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Cookie, Heart } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { playCozyChime, playCozyPop } from '../lib/cozyAudio';
import {
  PLUSHIE_ROSTER,
  RUB_COOLDOWN_MS,
  RUB_DISTANCE_PX,
  RUB_MAX_TICKS_PER_GESTURE,
  getOutfitInfo,
  getPlushieInfo,
  getPlushieOutfit,
  getRoomThemeInfo,
  getTimeOfDayBucket,
  type KidTummyInfo,
  type PlushieId,
  type SyncedRoomSpot,
  type TimeOfDayBucket,
} from '../lib/petLogic';
import {
  pickContextualPlushieQuip,
  pickDropSpotQuip,
  pickSmartRoamTarget,
  resolveRoomDropSpot,
  type RoomDropZone,
  type WindowWeatherMood,
} from '../lib/plushieRoom';
import type { PetStateRow } from '../lib/supabase';
import { PlushieArt, SuitcaseArt } from './PlushieArt';

export type CareInteractKind = 'cuddle' | 'rub' | 'cuddle_bubble' | 'snack_bubble';

interface PlushieRoomSceneProps {
  petState: PetStateRow;
  mood: 'happy' | 'napping' | 'packing';
  packingStage: 0 | 1 | 2 | 3;
  viewMode: 'group' | 'closeup';
  selectedId: PlushieId;
  feedBurstKey: number;
  lastFedPlushieId?: PlushieId | 'all' | null;
  heartsPerTap: number;
  heartsPerCuddleBubble: number;
  heartsPerSnack: number;
  hasSnacks: boolean;
  hungryIds: PlushieId[];
  tummyLevels: Record<PlushieId, 0 | 1 | 2 | 3>;
  selectedTummy: KidTummyInfo;
  partnerName?: string | null;
  visitDays?: number | null;
  shelfPhotoUrl?: string | null;
  syncedSpots?: Partial<Record<PlushieId, SyncedRoomSpot>>;
  windowWeather?: WindowWeatherMood;
  weeklyLeaderName?: string | null;
  onOpenShelfPolaroid?: () => void;
  onDropSpotPlaced?: (event: {
    id: PlushieId;
    x: number;
    y: number;
    zone: RoomDropZone;
    zoneLabel: string;
  }) => void;
  onStepPlushie: (delta: -1 | 1) => void;
  onCareInteract: (event: {
    id: PlushieId;
    kind: CareInteractKind;
  }) => { heartsAwarded: number; customQuip?: string } | void;
}

interface RoamActor {
  x: number;
  y: number;
  facing: 1 | -1;
  walking: boolean;
  moveDuration: number;
  placedUntil?: number;
}

interface HeartPopup {
  key: number;
  id: PlushieId;
  amount: number;
  kind: CareInteractKind;
}

const INITIAL_ACTORS: Record<PlushieId, RoamActor> = {
  rogers: { x: 19, y: 60, facing: 1, walking: false, moveDuration: 2.4 },
  charles: { x: 39, y: 59, facing: 1, walking: false, moveDuration: 2.4 },
  lanabelle: { x: 61, y: 60, facing: -1, walking: false, moveDuration: 2.4 },
  miffy: { x: 81, y: 59, facing: -1, walking: false, moveDuration: 2.4 },
  ellie: { x: 15, y: 81, facing: 1, walking: false, moveDuration: 2.4 },
  ella: { x: 31, y: 76, facing: 1, walking: false, moveDuration: 2.4 },
  pammy: { x: 46, y: 86, facing: 1, walking: false, moveDuration: 2.4 },
  bows: { x: 61, y: 78, facing: -1, walking: false, moveDuration: 2.4 },
  chubs: { x: 75, y: 86, facing: -1, walking: false, moveDuration: 2.4 },
  snowy: { x: 86, y: 77, facing: -1, walking: false, moveDuration: 2.4 },
};

function skyGradient(tod: TimeOfDayBucket, sleeping: boolean): { top: string; bot: string } {
  if (sleeping || tod === 'night') return { top: '#1E2744', bot: '#3A4670' };
  if (tod === 'morning') return { top: '#9AD0EC', bot: '#FCE4B8' };
  if (tod === 'evening') return { top: '#E99B87', bot: '#F8D49B' };
  return { top: '#8EC5EA', bot: '#D7EDF9' };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function PlushieRoomScene({
  petState,
  mood,
  packingStage,
  viewMode,
  selectedId,
  feedBurstKey,
  lastFedPlushieId,
  heartsPerTap,
  hasSnacks,
  hungryIds,
  tummyLevels,
  selectedTummy,
  partnerName,
  visitDays,
  shelfPhotoUrl,
  syncedSpots,
  windowWeather = null,
  weeklyLeaderName = null,
  onOpenShelfPolaroid,
  onDropSpotPlaced,
  onStepPlushie,
  onCareInteract,
}: PlushieRoomSceneProps) {
  const [actors, setActors] = useState<Record<PlushieId, RoamActor>>(INITIAL_ACTORS);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 340,
    height: 288,
  });
  const [needs, setNeeds] = useState<Partial<Record<PlushieId, 'cuddle' | 'snack'>>>({});
  const [hopCounts, setHopCounts] = useState<Partial<Record<PlushieId, number>>>({});
  const [popups, setPopups] = useState<HeartPopup[]>([]);
  const [activeQuip, setActiveQuip] = useState<{ id: PlushieId; text: string; key: number } | null>(
    null,
  );
  const [showFeedBurst, setShowFeedBurst] = useState(false);
  const [draggingId, setDraggingId] = useState<PlushieId | null>(null);
  const [dragZoneLabel, setDragZoneLabel] = useState<string | null>(null);
  const [rubbingId, setRubbingId] = useState<PlushieId | null>(null);
  const [munchIds, setMunchIds] = useState<Partial<Record<PlushieId, number>>>({});

  const stageRef = useRef<HTMLDivElement | null>(null);
  const closeupDirRef = useRef<-1 | 1>(1);
  const quipTimerRef = useRef<number | null>(null);
  const feedTimerRef = useRef<number | null>(null);
  const walkTimersRef = useRef<Partial<Record<PlushieId, number>>>({});
  const munchTimersRef = useRef<Partial<Record<PlushieId, number>>>({});
  const popupTimersRef = useRef<number[]>([]);
  const hasSnacksRef = useRef(hasSnacks);
  hasSnacksRef.current = hasSnacks;
  const hungryIdsRef = useRef<Set<PlushieId>>(new Set(hungryIds));
  hungryIdsRef.current = new Set(hungryIds);
  const draggingIdRef = useRef<PlushieId | null>(null);
  draggingIdRef.current = draggingId;
  const dragStateRef = useRef<{
    id: PlushieId;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    lastX: number;
    lastY: number;
  } | null>(null);
  const suppressClickIdRef = useRef<PlushieId | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const rubStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
    accumDist: number;
    didRub: boolean;
    lastSoundAt: number;
    lastRewardAt: number;
    gestureTicks: number;
  }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    accumDist: 0,
    didRub: false,
    lastSoundAt: 0,
    lastRewardAt: 0,
    gestureTicks: 0,
  });
  const appliedSpotsRef = useRef<Record<string, string>>({});
  const activeQuipRef = useRef(activeQuip);
  activeQuipRef.current = activeQuip;
  const tummyLevelsRef = useRef(tummyLevels);
  tummyLevelsRef.current = tummyLevels;
  const windowWeatherRef = useRef<WindowWeatherMood>(windowWeather);
  windowWeatherRef.current = windowWeather;
  const tapSeqRef = useRef(0);

  const sleeping = mood === 'napping';
  const theme = getRoomThemeInfo(petState.room_theme);
  const activeDecor = new Set(petState.room_decor ?? ['fairy_lights', 'cozy_rug']);
  const activeDecorList = [...activeDecor];
  const activeDecorRef = useRef<string[]>(activeDecorList);
  activeDecorRef.current = activeDecorList;
  const tod = getTimeOfDayBucket(new Date().getHours());
  const sky = skyGradient(tod, sleeping);
  const isDarkTheme =
    theme.id === 'starlight_attic' ||
    theme.id === 'midnight_observatory' ||
    theme.id === 'rainy_cabin' ||
    sleeping;
  const isRainyCabin = theme.id === 'rainy_cabin';
  const showWindowRain = (isRainyCabin || windowWeather === 'rain') && !sleeping;
  const showWindowSnow = windowWeather === 'snow' && !sleeping;

  // Hydrate synced partner placements only once per unique spot timestamp (prevents re-teleport glitches)
  useEffect(() => {
    if (!syncedSpots) return;
    setActors((prev) => {
      let changed = false;
      const next: Record<PlushieId, RoamActor> = { ...prev };
      for (const [key, spot] of Object.entries(syncedSpots) as [PlushieId, SyncedRoomSpot][]) {
        if (!spot || key === draggingIdRef.current) continue;
        if (appliedSpotsRef.current[key] === spot.at) continue;
        appliedSpotsRef.current[key] = spot.at;
        const curr = next[key];
        if (!curr) continue;
        if (Math.hypot(curr.x - spot.x, curr.y - spot.y) > 1.2) {
          next[key] = {
            ...curr,
            x: spot.x,
            y: spot.y,
            facing: spot.x < curr.x ? -1 : 1,
            walking: false,
            moveDuration: 0.45,
            placedUntil: Date.now() + 60_000,
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [syncedSpots]);

  // Measure room stage so roaming uses GPU translate3d() pixels instead of left/top layout
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const triggerMunch = (ids: PlushieId[]) => {
    setMunchIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = (next[id] ?? 0) + 1;
      return next;
    });
    for (const id of ids) {
      const existing = munchTimersRef.current[id];
      if (typeof existing === 'number') window.clearTimeout(existing);
      munchTimersRef.current[id] = window.setTimeout(() => {
        setMunchIds((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }, 950);
    }
  };

  useEffect(() => {
    const walkTimers = walkTimersRef.current;
    const munchTimers = munchTimersRef.current;
    const popupTimers = popupTimersRef.current;
    return () => {
      if (quipTimerRef.current !== null) window.clearTimeout(quipTimerRef.current);
      if (feedTimerRef.current !== null) window.clearTimeout(feedTimerRef.current);
      for (const timer of Object.values(walkTimers)) {
        if (typeof timer === 'number') window.clearTimeout(timer);
      }
      for (const timer of Object.values(munchTimers)) {
        if (typeof timer === 'number') window.clearTimeout(timer);
      }
      for (const timer of popupTimers) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  useEffect(() => {
    if (feedBurstKey <= 0) return;
    setShowFeedBurst(true);
    const ids =
      lastFedPlushieId && lastFedPlushieId !== 'all'
        ? [lastFedPlushieId]
        : PLUSHIE_ROSTER.map((k) => k.id);
    triggerMunch(ids);
    if (feedTimerRef.current !== null) window.clearTimeout(feedTimerRef.current);
    feedTimerRef.current = window.setTimeout(() => setShowFeedBurst(false), 1200);
  }, [feedBurstKey, lastFedPlushieId]);

  // Calm autonomous roaming engine (paused when napping, in Close-Up, dragging, or reduced-motion)
  useEffect(() => {
    if (viewMode !== 'group' || sleeping || prefersReducedMotion()) return;

    const interval = window.setInterval(() => {
      const now = Date.now();
      setActors((prev) => {
        const idleIds = PLUSHIE_ROSTER.map((p) => p.id).filter(
          (id) =>
            !prev[id].walking &&
            id !== draggingIdRef.current &&
            (prev[id].placedUntil ?? 0) <= now,
        );
        if (idleIds.length === 0) return prev;

        const moveCount = Math.random() < 0.22 && idleIds.length >= 2 ? 2 : 1;
        const next: Record<PlushieId, RoamActor> = { ...prev };

        for (let m = 0; m < moveCount; m += 1) {
          const pickIdx = Math.floor(Math.random() * idleIds.length);
          const id = idleIds.splice(pickIdx, 1)[0];
          const curr = next[id];
          if (!curr) continue;

          const target = pickSmartRoamTarget({
            id,
            activeDecor: activeDecorRef.current,
            weatherMood: windowWeatherRef.current,
            currentActors: next,
            tummyLevel: tummyLevelsRef.current[id],
          });
          if (!target) continue;
          const dist = Math.hypot(target.x - curr.x, target.y - curr.y);
          const duration = Math.min(3.8, Math.max(1.4, (1.6 + dist * 0.045) * target.durationScale));

          next[id] = {
            x: target.x,
            y: target.y,
            facing: target.x < curr.x ? -1 : 1,
            walking: true,
            moveDuration: duration,
          };

          const arrivedX = target.x;
          const arrivedY = target.y;
          const existingTimer = walkTimersRef.current[id];
          if (typeof existingTimer === 'number') window.clearTimeout(existingTimer);
          walkTimersRef.current[id] = window.setTimeout(() => {
            setActors((latest) => {
              const updated: Record<PlushieId, RoamActor> = {
                ...latest,
                [id]: { ...latest[id], walking: false },
              };
              // Neighbor greeting when landing near another kid
              if (!activeQuipRef.current && Math.random() < 0.28) {
                const neighbor = PLUSHIE_ROSTER.find(
                  (other) =>
                    other.id !== id &&
                    Math.hypot(latest[other.id].x - arrivedX, latest[other.id].y - arrivedY) < 20,
                );
                if (neighbor) {
                  updated[id] = {
                    ...updated[id],
                    facing: latest[neighbor.id].x < arrivedX ? -1 : 1,
                  };
                  tapSeqRef.current += 1;
                  const gSeq = tapSeqRef.current;
                  setActiveQuip({ id, text: `Hi ${neighbor.name}!`, key: gSeq });
                  if (quipTimerRef.current !== null) window.clearTimeout(quipTimerRef.current);
                  quipTimerRef.current = window.setTimeout(() => {
                    setActiveQuip((c) => (c?.key === gSeq ? null : c));
                  }, 2100);
                }
              }
              return updated;
            });
          }, Math.round(duration * 1000) + 60);
        }

        return next;
      });
    }, 3400);

    return () => window.clearInterval(interval);
  }, [viewMode, sleeping]);

  // Clear snack bubbles immediately on kids who just became well fed
  useEffect(() => {
    const hungrySet = new Set(hungryIds);
    setNeeds((prev) => {
      let changed = false;
      const next: Partial<Record<PlushieId, 'cuddle' | 'snack'>> = {};
      for (const [key, value] of Object.entries(prev) as [PlushieId, 'cuddle' | 'snack'][]) {
        if (value === 'snack' && !hungrySet.has(key)) {
          changed = true;
          continue;
        }
        next[key] = value;
      }
      return changed ? next : prev;
    });
  }, [hungryIds]);

  // Spawn floating ❤️ (cuddle) & 🍪 (snack — hungry kids only!) request bubbles gently
  useEffect(() => {
    if (sleeping) {
      setNeeds({});
      return;
    }

    const seedTimer = window.setTimeout(() => {
      setNeeds((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const pool = [...PLUSHIE_ROSTER.map((p) => p.id)].sort(() => Math.random() - 0.5);
        const first = pool[0];
        const second = pool[1];
        const seeded: Partial<Record<PlushieId, 'cuddle' | 'snack'>> = {};
        if (first) seeded[first] = 'cuddle';
        if (second) {
          seeded[second] =
            hasSnacksRef.current && hungryIdsRef.current.has(second) ? 'snack' : 'cuddle';
        }
        return seeded;
      });
    }, 1000);

    const spawner = window.setInterval(() => {
      setNeeds((prev) => {
        const activeCount = Object.keys(prev).length;
        if (activeCount >= 3) return prev;
        const candidates = PLUSHIE_ROSTER.map((p) => p.id).filter((id) => !prev[id]);
        if (candidates.length === 0) return prev;
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        const canAskSnack = hasSnacksRef.current && hungryIdsRef.current.has(pick);
        const wantSnack = canAskSnack && Math.random() < 0.4;
        return {
          ...prev,
          [pick]: wantSnack ? 'snack' : 'cuddle',
        };
      });
    }, 4600);

    return () => {
      window.clearTimeout(seedTimer);
      window.clearInterval(spawner);
    };
  }, [sleeping]);

  const stepCloseup = (delta: -1 | 1) => {
    closeupDirRef.current = delta;
    onStepPlushie(delta);
  };

  const showSpeechQuip = (id: PlushieId, text: string, seq: number) => {
    setActiveQuip({ id, text, key: seq });
    if (quipTimerRef.current !== null) window.clearTimeout(quipTimerRef.current);
    quipTimerRef.current = window.setTimeout(() => {
      setActiveQuip((curr) => (curr?.key === seq ? null : curr));
    }, 2400);
  };

  const handleKidTap = (id: PlushieId) => {
    if (suppressClickIdRef.current === id) {
      suppressClickIdRef.current = null;
      return;
    }

    tapSeqRef.current += 1;
    const seq = tapSeqRef.current;

    const activeNeed = needs[id];
    const kind: CareInteractKind =
      activeNeed === 'cuddle'
        ? 'cuddle_bubble'
        : activeNeed === 'snack'
          ? 'snack_bubble'
          : 'cuddle';

    if (activeNeed) {
      setNeeds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }

    if (kind === 'snack_bubble') {
      triggerMunch([id]);
    }

    const result = onCareInteract({ id, kind });
    const awarded = result?.heartsAwarded ?? heartsPerTap;
    const outfitId = getPlushieOutfit(petState, id);
    const outfitLabel = outfitId !== 'none' ? getOutfitInfo(outfitId).label : null;
    const quipText =
      result?.customQuip ??
      pickContextualPlushieQuip({
        id,
        seq,
        partnerName,
        visitDays,
        tummyLevel: tummyLevels[id] ?? 1,
        outfitLabel,
        weatherMood: windowWeather,
      });

    setHopCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    if (awarded > 0) {
      setPopups((prev) => [...prev.slice(-7), { key: seq, id, amount: awarded, kind }]);

      const popTimer = window.setTimeout(() => {
        setPopups((curr) => curr.filter((p) => p.key !== seq));
      }, 960);
      popupTimersRef.current.push(popTimer);
    }

    showSpeechQuip(id, quipText, seq);
  };

  const handleKidPointerDown = (id: PlushieId, e: React.PointerEvent<HTMLButtonElement>) => {
    if (viewMode === 'closeup') {
      e.stopPropagation();
      swipeStartRef.current = null;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
      rubStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
        accumDist: 0,
        didRub: false,
        lastSoundAt: 0,
        lastRewardAt: 0,
        gestureTicks: 0,
      };
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const actor = actors[id];
    dragStateRef.current = {
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      lastX: actor.x,
      lastY: actor.y,
    };
  };

  const handleKidPointerMove = (id: PlushieId, e: React.PointerEvent<HTMLButtonElement>) => {
    if (viewMode === 'closeup') {
      const rub = rubStateRef.current;
      if (!rub.active || (rub.pointerId !== null && rub.pointerId !== e.pointerId)) return;
      const step = Math.hypot(e.clientX - rub.lastX, e.clientY - rub.lastY);
      rub.lastX = e.clientX;
      rub.lastY = e.clientY;
      rub.accumDist += step;
      if (!rub.didRub && rub.accumDist >= 24) {
        rub.didRub = true;
        setRubbingId(id);
      }
      const now = Date.now();
      if (rub.accumDist >= RUB_DISTANCE_PX && now - rub.lastRewardAt >= RUB_COOLDOWN_MS) {
        rub.accumDist = 0;
        rub.lastRewardAt = now;
        swipeStartRef.current = null;
        setHopCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));

        if (now - rub.lastSoundAt > 350) {
          rub.lastSoundAt = now;
          playCozyPop();
        }

        if (rub.gestureTicks < RUB_MAX_TICKS_PER_GESTURE) {
          rub.gestureTicks += 1;
          tapSeqRef.current += 1;
          const seq = tapSeqRef.current;
          const res = onCareInteract({ id, kind: 'rub' });
          const awarded = res?.heartsAwarded ?? 0;
          if (awarded > 0) {
            setPopups((prev) => [...prev.slice(-7), { key: seq, id, amount: awarded, kind: 'cuddle' }]);
            const popTimer = window.setTimeout(() => {
              setPopups((curr) => curr.filter((p) => p.key !== seq));
            }, 900);
            popupTimersRef.current.push(popTimer);
          }
        }
      }
      return;
    }
    const drag = dragStateRef.current;
    if (!drag || drag.id !== id || drag.pointerId !== e.pointerId) return;

    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (!drag.moved) {
      if (dist < 8) return;
      drag.moved = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
      setDraggingId(id);
      const walkTimer = walkTimersRef.current[id];
      if (typeof walkTimer === 'number') window.clearTimeout(walkTimer);
    }

    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100 + 8;
    const xPct = Math.min(92, Math.max(8, rawX));
    const yPct = Math.min(93, Math.max(38, rawY));
    const facing: 1 | -1 = xPct < drag.lastX ? -1 : xPct > drag.lastX ? 1 : actors[id].facing;

    drag.lastX = xPct;
    drag.lastY = yPct;

    const spot = resolveRoomDropSpot(xPct, yPct, activeDecorRef.current);
    setDragZoneLabel(spot.zoneLabel);
    setActors((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        x: xPct,
        y: yPct,
        facing,
        walking: false,
        moveDuration: 0,
      },
    }));
  };

  const handleKidPointerUp = (
    id: PlushieId,
    e: React.PointerEvent<HTMLButtonElement>,
    cancelled: boolean,
  ) => {
    if (viewMode === 'closeup') {
      const rub = rubStateRef.current;
      rub.active = false;
      rub.pointerId = null;
      setRubbingId(null);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
      if (rub.didRub) {
        rub.didRub = false;
        suppressClickIdRef.current = id;
        window.setTimeout(() => {
          if (suppressClickIdRef.current === id) suppressClickIdRef.current = null;
        }, 200);
      }
      return;
    }
    const drag = dragStateRef.current;
    if (!drag || drag.id !== id || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    if (!drag.moved) return;

    suppressClickIdRef.current = id;
    window.setTimeout(() => {
      if (suppressClickIdRef.current === id) suppressClickIdRef.current = null;
    }, 240);

    const spot = resolveRoomDropSpot(drag.lastX, drag.lastY, activeDecorRef.current);
    setDraggingId(null);
    setDragZoneLabel(null);
    setActors((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        x: spot.x,
        y: spot.y,
        walking: false,
        moveDuration: 0.22,
        placedUntil: Date.now() + 60_000,
      },
    }));

    if (!cancelled) {
      tapSeqRef.current += 1;
      const seq = tapSeqRef.current;
      setHopCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
      playCozyPop();
      showSpeechQuip(id, pickDropSpotQuip(spot.zone, seq), seq);
      onDropSpotPlaced?.({
        id,
        x: spot.x,
        y: spot.y,
        zone: spot.zone,
        zoneLabel: spot.zoneLabel,
      });
    }
  };

  const handleStageTouchStart = (e: React.TouchEvent) => {
    if (viewMode !== 'closeup') return;
    if ((e.target as HTMLElement | null)?.closest('.room-plushie-btn')) {
      swipeStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    if (t) swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleStageTouchEnd = (e: React.TouchEvent) => {
    if (viewMode !== 'closeup') return;
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      stepCloseup(dx < 0 ? 1 : -1);
    }
  };

  const selectedInfo = getPlushieInfo(selectedId);

  const renderPlushieContent = (id: PlushieId, size: number, staggerIdx: number) => {
    const isSelected = id === selectedId;
    const isDragging = draggingId === id;
    const isMunching = Boolean(munchIds[id]);
    const hopCount = hopCounts[id] ?? 0;
    const outfitId = getPlushieOutfit(petState, id);
    const info = getPlushieInfo(id);
    const actor = actors[id];
    const activeNeed = needs[id];
    const kidPopups = popups.filter((p) => p.id === id);
    const isWalking = Boolean(actor?.walking && viewMode === 'group' && !sleeping && !isDragging);
    const breatheDelay = `${-(staggerIdx * 0.43).toFixed(2)}s`;
    const breatheDuration = sleeping
      ? `${(4.8 + (staggerIdx % 3) * 0.35).toFixed(2)}s`
      : `${(3.5 + (staggerIdx % 4) * 0.28).toFixed(2)}s`;

    const tummyLv = tummyLevels[id] ?? 1;
    return (
      <motion.button
        key={id}
        type="button"
        className={`room-plushie-btn ${isSelected ? 'is-selected' : ''} ${sleeping ? 'asleep' : 'alive'} ${isDragging ? 'is-dragging' : ''} ${rubbingId === id ? 'is-rubbing' : ''} ${!sleeping && tummyLv === 0 ? 'is-hungry' : ''} ${!sleeping && tummyLv === 3 ? 'is-zoomies' : ''}`}
        aria-label={
          activeNeed === 'cuddle'
            ? `Cuddle ${info.name} for bonus hearts`
            : activeNeed === 'snack'
              ? `Feed ${info.name}`
              : `Pet ${info.name}`
        }
        whileTap={isDragging ? undefined : { scale: 0.92 }}
        onPointerDown={(e) => handleKidPointerDown(id, e)}
        onPointerMove={(e) => handleKidPointerMove(id, e)}
        onPointerUp={(e) => handleKidPointerUp(id, e, false)}
        onPointerCancel={(e) => handleKidPointerUp(id, e, true)}
        onClick={() => handleKidTap(id)}
      >
        {/* Non-animated centering anchor for bouncy request bubble (never clipped or flipped) */}
        <div className="room-need-anchor" aria-hidden="true">
          <AnimatePresence>
            {!sleeping && activeNeed && (
              <motion.span
                key={activeNeed}
                className={`room-need-bubble ${activeNeed}`}
                initial={{ opacity: 0, scale: 0.3, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.25, y: -6 }}
                transition={{ type: 'spring', stiffness: 460, damping: 22 }}
              >
                {activeNeed === 'cuddle' ? (
                  <Heart size={12} fill="currentColor" strokeWidth={2.2} />
                ) : (
                  <Cookie size={12} strokeWidth={2.2} />
                )}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* Rising +N ❤️ popups (kept outside hop key so rapid taps never reset flight) */}
        <AnimatePresence>
          {kidPopups.map((popup) => (
            <motion.span
              key={popup.key}
              className={`room-heart-float-wrap`}
              initial={{ opacity: 0, y: 4, scale: 0.72 }}
              animate={{ opacity: [0, 1, 1, 0], y: -30, scale: 1.04 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.92, ease: 'easeOut' }}
              aria-hidden="true"
            >
              <span className={`room-heart-float ${popup.kind !== 'cuddle' ? 'bonus' : ''}`}>
                +{popup.amount} <Heart size={9} fill="currentColor" strokeWidth={2.2} />
              </span>
            </motion.span>
          ))}
        </AnimatePresence>

        {/* Inner bounce key isolates squish-stretch cuddle / cookie-munch / lift without remounting bubbles */}
        <motion.span
          key={`${hopCount}-${showFeedBurst ? feedBurstKey : 0}-${munchIds[id] ?? 0}`}
          className="room-plushie-bounce"
          initial={false}
          animate={
            isDragging
              ? { y: -8, scaleX: 1.06, scaleY: 1.06, rotate: 0 }
              : isMunching
                ? {
                    y: [0, -6, 0, -4, 0],
                    scaleX: [1, 1.1, 0.94, 1.08, 0.96, 1],
                    scaleY: [1, 0.9, 1.06, 0.92, 1.04, 1],
                    rotate: [0, -3, 3, -2, 0],
                  }
                : showFeedBurst
                  ? { y: [0, -14, 0, -7, 0], rotate: [0, -4, 4, 0] }
                  : hopCount > 0
                    ? {
                        y: [0, 3, -13, 0],
                        scaleX: [1, 1.15, 0.91, 1.04, 1],
                        scaleY: [1, 0.86, 1.12, 0.97, 1],
                        rotate: [0, -4, 4, 0],
                      }
                    : { y: 0, scaleX: 1, scaleY: 1, rotate: 0 }
          }
          transition={
            isDragging
              ? { duration: 0.12 }
              : isMunching
                ? { duration: 0.72, delay: showFeedBurst ? staggerIdx * 0.035 : 0, ease: 'easeOut' }
                : showFeedBurst
                  ? { duration: 0.72, delay: staggerIdx * 0.045, ease: 'easeOut' }
                  : { duration: 0.44, ease: 'easeOut' }
          }
        >
          {/* Soft idle or nap breathing (GPU scale only) */}
          <span
            className={`room-plushie-breathe ${sleeping ? 'is-nap' : 'is-awake'}`}
            style={{
              animationDelay: breatheDelay,
              animationDuration: breatheDuration,
            }}
          >
            {/* Facing flip isolated on sprite */}
            <span
              className="room-plushie-sprite"
              style={{
                transform: viewMode === 'group' ? `scaleX(${actor?.facing ?? 1})` : 'none',
              }}
            >
              {/* GPU translateY waddle while roaming */}
              <span className={`room-plushie-waddle ${isWalking ? 'is-walking' : ''}`}>
                <PlushieArt id={id} size={size} sleeping={sleeping} outfitId={outfitId} />
              </span>
            </span>
          </span>
        </motion.span>

        {/* Tiny cookie crumb sparkle while munching */}
        <AnimatePresence>
          {isMunching && !sleeping && (
            <motion.span
              key={`crumb-${munchIds[id]}`}
              className="room-munch-crumb"
              initial={{ opacity: 0, y: 2, scale: 0.5 }}
              animate={{ opacity: [0, 1, 1, 0], y: -14, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.68, ease: 'easeOut' }}
              aria-hidden="true"
            >
              <Cookie size={11} strokeWidth={2.4} />
            </motion.span>
          )}
        </AnimatePresence>

        {/* Food icon only when hungry in All 10 view (never flipped) */}
        {viewMode === 'group' && !sleeping && (tummyLevels[id] ?? 0) === 0 && (
          <span className="room-hungry-dot" aria-label="Hungry">
            <Cookie size={10} strokeWidth={2.5} aria-hidden="true" />
          </span>
        )}
      </motion.button>
    );
  };

  const dir = closeupDirRef.current;

  return (
    <div
      ref={stageRef}
      className={`room-stage ${viewMode === 'closeup' ? 'closeup' : 'group'} ${sleeping ? 'napping' : ''}`}
      style={{
        background: `linear-gradient(180deg, ${theme.palette.wallTop} 0%, ${theme.palette.wallBot} 60%, ${theme.palette.floorTop} 60%, ${theme.palette.floorBot} 100%)`,
        borderColor: theme.palette.border,
      }}
      onTouchStart={handleStageTouchStart}
      onTouchEnd={handleStageTouchEnd}
    >
      {/* Dim cozy overlay when napping */}
      {sleeping && <div className="room-nap-tint" aria-hidden="true" />}

      {/* Back-wall SVG architecture & decor props */}
      <svg
        className="room-backdrop-svg"
        viewBox="0 0 360 272"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`roomSky-${tod}-${sleeping ? 'n' : 'd'}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={sky.top} />
            <stop offset="100%" stopColor={sky.bot} />
          </linearGradient>
          <clipPath id="room-shelf-polaroid-clip">
            <rect x="46.5" y="5.5" width="15" height="15" rx="1" />
          </clipPath>
        </defs>

        <rect x="0" y="159" width="360" height="7" fill={theme.palette.benchEdge} opacity="0.28" />

        <g transform="translate(136, 28)">
          <rect
            x="0"
            y="0"
            width="88"
            height="68"
            rx="10"
            fill={`url(#roomSky-${tod}-${sleeping ? 'n' : 'd'})`}
            stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'}
            strokeWidth="4"
          />
          {tod === 'night' || sleeping ? (
            <g>
              <circle cx="62" cy="21" r="8" fill="#FBE8A6" />
              <circle cx="66" cy="18" r="7" fill={sky.top} />
              <circle cx="22" cy="19" r="1.5" fill="#FFFFFF" opacity="0.85" />
              <circle cx="38" cy="14" r="1.2" fill="#FFFFFF" opacity="0.7" />
              <circle cx="28" cy="42" r="1.1" fill="#FFFFFF" opacity="0.65" />
              <circle cx="68" cy="46" r="1.3" fill="#FFFFFF" opacity="0.75" />
            </g>
          ) : (
            <g>
              <circle
                cx={tod === 'morning' ? 24 : tod === 'evening' ? 62 : 44}
                cy={tod === 'evening' ? 42 : 22}
                r={tod === 'evening' ? 10 : 8.5}
                fill={tod === 'evening' ? '#FFE29A' : '#FFF1B8'}
              />
              <ellipse cx="32" cy="46" rx="13" ry="5.5" fill="#FFFFFF" opacity="0.65" />
              <ellipse cx="44" cy="42" rx="9.5" ry="5.5" fill="#FFFFFF" opacity="0.65" />
            </g>
          )}
          <line x1="44" y1="2" x2="44" y2="66" stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'} strokeWidth="2.5" />
          <line x1="2" y1="35" x2="86" y2="35" stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'} strokeWidth="2.5" />
          {showWindowRain && (
            <g className="room-window-rain" stroke="#DCE8F2" strokeWidth="1.2" strokeLinecap="round" opacity="0.68">
              <line x1="16" y1="10" x2="11" y2="24" />
              <line x1="34" y1="18" x2="29" y2="32" />
              <line x1="58" y1="12" x2="53" y2="26" />
              <line x1="74" y1="20" x2="69" y2="34" />
              <line x1="22" y1="44" x2="17" y2="58" />
              <line x1="64" y1="42" x2="59" y2="56" />
            </g>
          )}
          {showWindowSnow && (
            <g className="room-window-snow" fill="#FFFFFF" opacity="0.88">
              <circle cx="18" cy="14" r="1.8" />
              <circle cx="38" cy="24" r="1.4" />
              <circle cx="62" cy="16" r="1.9" />
              <circle cx="72" cy="36" r="1.5" />
              <circle cx="24" cy="48" r="1.6" />
              <circle cx="52" cy="52" r="1.3" />
            </g>
          )}
          <rect x="-5" y="66" width="98" height="6" rx="3" fill={isDarkTheme ? '#6B6275' : '#DEC8B6'} />
        </g>

        {weeklyLeaderName && (
          <g transform="translate(142, 74)">
            <path d="M5 4 H19 V10 C19 14.5 15.5 16.5 12 16.5 C8.5 16.5 5 14.5 5 10 Z" fill="#F2C14E" stroke="#C59227" strokeWidth="1" />
            <path d="M5 6 H2.5 C2.5 9.5 3.6 11 5.5 11.2 M19 6 H21.5 C21.5 9.5 20.4 11 18.5 11.2" fill="none" stroke="#C59227" strokeWidth="1.2" />
            <rect x="10.2" y="16" width="3.6" height="3.2" fill="#D4A130" />
            <rect x="7" y="19" width="10" height="2.4" rx="1" fill="#B5841F" />
          </g>
        )}

        {activeDecor.has('cookie_jar') && (
          <g transform="translate(194, 72)">
            <rect x="2" y="6" width="18" height="17" rx="5" fill="rgba(255,255,255,0.72)" stroke="#CBB4A2" strokeWidth="1.2" />
            <circle cx="8" cy="18" r="3.4" fill="#C99259" />
            <circle cx="14" cy="17" r="3.4" fill="#B87E45" />
            <circle cx="11" cy="13" r="3.2" fill="#D49F66" />
            <rect x="4" y="2" width="14" height="4" rx="2" fill="#D98B7C" />
            <circle cx="11" cy="1" r="1.8" fill="#B6695B" />
          </g>
        )}

        {activeDecor.has('window_curtains') && (
          <g>
            <path d="M126 24 L147 24 L143 68 Q137 70 132 68 L124 102 L120 102 Z" fill={isDarkTheme ? '#6A657A' : '#F6ECE2'} stroke={isDarkTheme ? '#504A60' : '#D5C2B2'} strokeWidth="1.2" />
            <path d="M234 24 L213 24 L217 68 Q223 70 228 68 L236 102 L240 102 Z" fill={isDarkTheme ? '#6A657A' : '#F6ECE2'} stroke={isDarkTheme ? '#504A60' : '#D5C2B2'} strokeWidth="1.2" />
            <rect x="122" y="66" width="17" height="3.5" rx="1.75" fill="#E3B34C" />
            <rect x="221" y="66" width="17" height="3.5" rx="1.75" fill="#E3B34C" />
          </g>
        )}

        {activeDecor.has('wall_garland') && (
          <g>
            <path d="M0 18 Q62 34 124 20" fill="none" stroke={isDarkTheme ? '#8E8398' : '#A9927E'} strokeWidth="1.2" />
            <polygon points="14,22 28,24 20,37" fill="#F2B8C2" />
            <polygon points="36,26 50,27 42,40" fill="#F7E1A0" />
            <polygon points="58,28 72,27 65,41" fill="#A9CDB7" />
            <polygon points="80,26 94,24 88,38" fill="#B6CEE8" />
            <path d="M236 20 Q298 34 360 18" fill="none" stroke={isDarkTheme ? '#8E8398' : '#A9927E'} strokeWidth="1.2" />
            <polygon points="266,24 280,26 272,39" fill="#B6CEE8" />
            <polygon points="288,27 302,28 295,41" fill="#F2B8C2" />
            <polygon points="310,27 324,25 318,39" fill="#F7E1A0" />
            <polygon points="332,23 346,20 340,34" fill="#A9CDB7" />
          </g>
        )}

        {activeDecor.has('hanging_ivy') && (
          <g transform="translate(58, 0)">
            <line x1="16" y1="0" x2="8" y2="28" stroke="#A9927E" strokeWidth="1.3" />
            <line x1="16" y1="0" x2="24" y2="28" stroke="#A9927E" strokeWidth="1.3" />
            <rect x="4" y="28" width="24" height="14" rx="5" fill="#F5EDE4" stroke="#CEB9A6" strokeWidth="1.2" />
            <circle cx="8" cy="44" r="4.5" fill="#6A9A6E" />
            <circle cx="14" cy="52" r="4" fill="#528258" />
            <circle cx="24" cy="45" r="4.2" fill="#7AAE7E" />
            <circle cx="21" cy="55" r="3.6" fill="#528258" />
            <circle cx="7" cy="59" r="3.4" fill="#7AAE7E" />
          </g>
        )}

        {activeDecor.has('moon_lamp') && (
          <g transform="translate(94, 48)">
            <circle cx="14" cy="14" r="18" fill="#FFE6A3" opacity={isDarkTheme ? 0.28 : 0.16} />
            <circle cx="14" cy="14" r="11" fill="#FBE29A" />
            <circle cx="18.5" cy="11.5" r="9.5" fill={theme.palette.wallTop} />
          </g>
        )}

        {activeDecor.has('mini_fireplace') && (
          <g transform="translate(314, 114)">
            <rect x="14" y="0" width="8" height="22" fill="#3C373A" />
            <rect x="2" y="18" width="34" height="32" rx="6" fill="#464044" stroke="#2D282C" strokeWidth="1.5" />
            <rect x="7" y="24" width="24" height="18" rx="4" fill="#2A2120" stroke="#D1A943" strokeWidth="1.2" />
            <g className={sleeping ? '' : 'room-hearth-flame'}>
              <path d="M13 40 Q19 26 25 40 Z" fill="#F29E4C" />
              <path d="M16 40 Q19 31 22 40 Z" fill="#FFE08C" />
            </g>
            <rect x="0" y="50" width="38" height="4" rx="2" fill="#342E32" />
          </g>
        )}

        {activeDecor.has('bookshelf') && (
          <g transform="translate(246, 30)">
            <rect x="0" y="26" width="74" height="6" rx="3" fill="#B68B6B" />
            <rect x="8" y="10" width="8" height="16" rx="1.5" fill="#D66E63" />
            <rect x="17" y="6" width="7" height="20" rx="1.5" fill="#5F8D6E" />
            <rect x="25" y="12" width="9" height="14" rx="1.5" fill="#E3AA4B" />
            <rect x="44" y="3" width="20" height="23" rx="2" fill="#FFFFFF" stroke="#E0D2C5" strokeWidth="1" />
            {shelfPhotoUrl ? (
              <image
                href={shelfPhotoUrl}
                x="46.5"
                y="5.5"
                width="15"
                height="15"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#room-shelf-polaroid-clip)"
              />
            ) : (
              <rect x="47" y="6" width="14" height="14" rx="1" fill="#F2CFC6" />
            )}
          </g>
        )}

        {activeDecor.has('record_player') && (
          <g transform="translate(242, 78)">
            <rect x="0" y="22" width="68" height="7" rx="3" fill="#B88E6F" />
            <rect x="9" y="8" width="50" height="14" rx="3.5" fill="#E7C8B5" stroke="#B68B6B" strokeWidth="1.5" />
            <ellipse cx="28" cy="11" rx="13" ry="4.5" fill="#2A2422" />
            <ellipse cx="28" cy="11" rx="3.5" ry="1.4" fill="#D66E63" />
            <line x1="48" y1="9" x2="38" y2="12" stroke="#6F564A" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="51" cy="16" r="2.2" fill="#6F564A" />
            {!sleeping && (
              <g className="room-music-note" fill={isDarkTheme ? '#F6D48A' : '#B9645B'}>
                <text x="58" y="10" fontSize="13" fontWeight="700">♪</text>
              </g>
            )}
          </g>
        )}

        {activeDecor.has('potted_plant') && (
          <g transform="translate(28, 60)">
            <line x1="15" y1="64" x2="10" y2="104" stroke="#9E7454" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="41" y1="64" x2="46" y2="104" stroke="#9E7454" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M26 37 C22 18 12 8 6 12 C4 20 14 31 24 37 Z" fill="#528258" />
            <path d="M27 37 C24 14 24 4 32 5 C37 12 34 25 29 37 Z" fill="#6A9A6E" />
            <path d="M30 37 C36 18 46 9 52 14 C53 23 43 32 32 37 Z" fill="#528258" />
            <path d="M24 38 C12 28 2 24 2 30 C4 36 14 39 23 40 Z" fill="#7AAE7E" />
            <path d="M12 16 L22 31 M30 11 L28 32 M46 18 L34 32" stroke="#9EC7A0" strokeWidth="1" strokeLinecap="round" opacity="0.55" />
            <path d="M12 38 L44 38 L40 62 L16 62 Z" fill="#C97E67" />
            <rect x="10" y="35" width="36" height="6" rx="2.5" fill="#B56A54" />
            <rect x="10" y="60" width="36" height="5" rx="2" fill="#B88E6F" />
          </g>
        )}

        {activeDecor.has('fairy_lights') && (
          <g>
            <path
              d="M0 10 Q90 32 180 12 Q270 32 360 10"
              fill="none"
              stroke={isDarkTheme ? '#8E8398' : '#A9927E'}
              strokeWidth="1.5"
            />
            {[
              [38, 20],
              [82, 24],
              [130, 21],
              [180, 14],
              [230, 21],
              [278, 24],
              [322, 20],
            ].map(([cx, cy], idx) => (
              <g key={idx} className={sleeping ? '' : 'room-bulb'}>
                <circle cx={cx} cy={cy} r="7" fill="#FFE08C" opacity={isDarkTheme ? 0.36 : 0.25} />
                <circle cx={cx} cy={cy} r="3.4" fill="#FFF0B8" />
              </g>
            ))}
          </g>
        )}

        {viewMode === 'group' && (
          <g>
            <rect
              x="28"
              y="136"
              width="304"
              height="42"
              rx="14"
              fill={theme.palette.bench}
              stroke={theme.palette.benchEdge}
              strokeWidth="2"
            />
            <rect
              x="22"
              y="160"
              width="316"
              height="18"
              rx="8"
              fill={theme.palette.bench}
              stroke={theme.palette.benchEdge}
              strokeWidth="2"
            />
          </g>
        )}

        {activeDecor.has('cozy_rug') && (
          <g>
            <ellipse
              cx="180"
              cy="228"
              rx={viewMode === 'group' ? 148 : 96}
              ry={viewMode === 'group' ? 28 : 20}
              fill={theme.palette.rugRim}
            />
            <ellipse
              cx="180"
              cy="228"
              rx={viewMode === 'group' ? 138 : 86}
              ry={viewMode === 'group' ? 21 : 14}
              fill={theme.palette.rug}
            />
          </g>
        )}

        {activeDecor.has('floor_pillows') && viewMode === 'group' && (
          <g transform="translate(8, 192)">
            <rect x="2" y="14" width="36" height="16" rx="8" fill="#8FB19D" stroke="#6E927D" strokeWidth="1.2" />
            <rect x="6" y="3" width="30" height="14" rx="7" fill="#F2B8C2" stroke="#D18E9B" strokeWidth="1.2" />
          </g>
        )}

        {activeDecor.has('beanbag') && viewMode === 'group' && (
          <g transform="translate(292, 184)">
            <ellipse cx="30" cy="30" rx="28" ry="18" fill={isDarkTheme ? '#6A5B82' : '#D99E8B'} stroke={isDarkTheme ? '#4F4265' : '#B97E6B'} strokeWidth="1.5" />
            <path d="M12 24 Q30 14 48 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {activeDecor.has('tea_table') && viewMode === 'group' && (
          <g transform="translate(138, 209)">
            <line x1="22" y1="21" x2="19" y2="28" stroke="#8F6748" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="62" y1="21" x2="65" y2="28" stroke="#8F6748" strokeWidth="3.2" strokeLinecap="round" />
            <ellipse cx="42" cy="20" rx="34" ry="7.2" fill="#B58B69" />
            <ellipse cx="42" cy="17" rx="34" ry="6.8" fill="#CFA581" />
            <rect x="26" y="9" width="10" height="8.5" rx="2.2" fill="#FFFFFF" stroke="#E0CFC1" strokeWidth="1" />
            <path d="M36 11 C39 11 39 15 36 15" fill="none" stroke="#E0CFC1" strokeWidth="1.2" />
            <rect x="48" y="9" width="10" height="8.5" rx="2.2" fill="#F2CFC6" stroke="#D39D92" strokeWidth="1" />
            <path d="M58 11 C61 11 61 15 58 15" fill="none" stroke="#D39D92" strokeWidth="1.2" />
            {!sleeping && (
              <g fill="none" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.72">
                <path d="M30 7 C29 5 32 4 30 2" />
                <path d="M53 7 C52 5 55 4 53 2" />
              </g>
            )}
          </g>
        )}
      </svg>

      {activeDecor.has('bookshelf') && onOpenShelfPolaroid && (
        <button
          type="button"
          className="room-shelf-polaroid-hit"
          aria-label="Customize Polaroid on shelf"
          onClick={onOpenShelfPolaroid}
        />
      )}

      {weeklyLeaderName && (
        <button
          type="button"
          className="room-trophy-hit"
          aria-label={`Cozy Cup leader: ${weeklyLeaderName}`}
          onClick={() => {
            tapSeqRef.current += 1;
            const seq = tapSeqRef.current;
            playCozyChime();
            showSpeechQuip(selectedId, `Cozy Cup leader: ${weeklyLeaderName}!`, seq);
          }}
        />
      )}

      {sleeping && (
        <span className="zzz-float" aria-hidden="true">
          z z
        </span>
      )}

      <div className="room-overlay-center mid">
        <AnimatePresence>
          {showFeedBurst && (
            <motion.div
              key={`feed-${feedBurstKey}`}
              className="room-feed-burst"
              initial={{ opacity: 0, y: 8, scale: 0.7 }}
              animate={{ opacity: [0, 1, 1, 0], y: -26, scale: 1.05 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: 'easeOut' }}
              aria-hidden="true"
            >
              <Cookie size={20} strokeWidth={2.2} />
              <span>Yum!</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="room-overlay-center top">
        <AnimatePresence mode="wait">
          {draggingId && dragZoneLabel ? (
            <motion.div
              key="drop-hint"
              className="room-drop-hint"
              initial={{ opacity: 0, y: -4, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.94 }}
              transition={{ duration: 0.14 }}
              aria-live="polite"
            >
              Drop on {dragZoneLabel}
            </motion.div>
          ) : activeQuip ? (
            <motion.div
              key={activeQuip.key}
              className="room-speech-bubble"
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.95 }}
              transition={{ duration: 0.18 }}
              role="status"
            >
              <span className="room-quip-name">{getPlushieInfo(activeQuip.id).name}:</span>{' '}
              <span className="room-quip-text">{activeQuip.text}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <AnimatePresence mode="wait">
        {viewMode === 'group' ? (
          <motion.div
            key="room-group"
            className="room-roam-layer"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {PLUSHIE_ROSTER.map((kid, idx) => {
              const actor = actors[kid.id];
              const size = actor.y < 68 ? 50 : 54;
              const px = (actor.x / 100) * stageSize.width;
              const py = (actor.y / 100) * stageSize.height;
              const isDragging = draggingId === kid.id;
              return (
                <div
                  key={kid.id}
                  className={`room-roam-actor ${isDragging ? 'is-dragging' : ''}`}
                  style={{
                    transform: `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -92%)`,
                    zIndex: isDragging ? 120 : Math.round(actor.y),
                    transitionDuration: isDragging ? '0s' : `${actor.moveDuration}s`,
                  }}
                >
                  {renderPlushieContent(kid.id, size, idx)}
                </div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="room-closeup"
            className="room-closeup-shell"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              className="closeup-nav-btn left"
              aria-label="Previous plushie"
              onClick={() => stepCloseup(-1)}
            >
              <ChevronLeft size={22} strokeWidth={2.3} aria-hidden="true" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              className="closeup-nav-btn right"
              aria-label="Next plushie"
              onClick={() => stepCloseup(1)}
            >
              <ChevronRight size={22} strokeWidth={2.3} aria-hidden="true" />
            </motion.button>

            <div className="room-closeup-layer">
              <AnimatePresence mode="wait" custom={dir}>
                <motion.div
                  key={selectedId}
                  initial={{ opacity: 0.3, x: dir * 34, scale: 0.94 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0.2, x: -dir * 26, scale: 0.95 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  {renderPlushieContent(selectedId, 162, 0)}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="closeup-nameplate">
              <div className="closeup-name-main">
                <strong>{selectedInfo.name}</strong>
              </div>

              <div className="closeup-tummy-wrap">
                <div
                  className="tummy-meter"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={3}
                  aria-valuenow={selectedTummy.level}
                  aria-label={`${selectedInfo.name} tummy fullness`}
                >
                  {[1, 2, 3].map((bar) => (
                    <span
                      key={bar}
                      className={`tummy-seg ${
                        bar <= selectedTummy.level
                          ? selectedTummy.level === 3
                            ? 'full'
                            : selectedTummy.level === 2
                              ? 'mid'
                              : 'low'
                          : ''
                      }`}
                    />
                  ))}
                </div>
                {selectedTummy.isFull ? (
                  <span className="closeup-status-pill fed">
                    <Check size={10} strokeWidth={2.6} aria-hidden="true" />
                    <span>Full · {selectedTummy.hoursUntilNextDrop}h</span>
                  </span>
                ) : (
                  <span className="closeup-status-pill hungry">
                    <span>{selectedTummy.label}</span>
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {packingStage > 0 && (
        <div className="room-suitcase-wrap">
          <SuitcaseArt stage={packingStage as 1 | 2 | 3} />
        </div>
      )}
    </div>
  );
}
