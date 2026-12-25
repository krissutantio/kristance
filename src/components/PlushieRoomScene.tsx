import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Cookie, Heart } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  PLUSHIE_ROSTER,
  getPlushieInfo,
  getPlushieOutfit,
  getRoomThemeInfo,
  getTimeOfDayBucket,
  pickPlushieQuip,
  type KidTummyInfo,
  type PlushieId,
  type TimeOfDayBucket,
} from '../lib/petLogic';
import type { PetStateRow } from '../lib/supabase';
import { PlushieArt, SuitcaseArt } from './PlushieArt';

export type CareInteractKind = 'cuddle' | 'cuddle_bubble' | 'snack_bubble';

interface PlushieRoomSceneProps {
  petState: PetStateRow;
  mood: 'happy' | 'napping' | 'packing';
  packingStage: 0 | 1 | 2 | 3;
  viewMode: 'group' | 'closeup';
  selectedId: PlushieId;
  feedBurstKey: number;
  heartsPerTap: number;
  heartsPerCuddleBubble: number;
  heartsPerSnack: number;
  hasSnacks: boolean;
  hungryIds: PlushieId[];
  tummyLevels: Record<PlushieId, 0 | 1 | 2 | 3>;
  selectedTummy: KidTummyInfo;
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
}

interface HeartPopup {
  key: number;
  id: PlushieId;
  amount: number;
  kind: CareInteractKind;
}

const INITIAL_ACTORS: Record<PlushieId, RoamActor> = {
  rogers: { x: 19, y: 60, facing: 1, walking: false, moveDuration: 2 },
  charles: { x: 39, y: 59, facing: 1, walking: false, moveDuration: 2 },
  lanabelle: { x: 61, y: 60, facing: -1, walking: false, moveDuration: 2 },
  miffy: { x: 81, y: 59, facing: -1, walking: false, moveDuration: 2 },
  ellie: { x: 15, y: 81, facing: 1, walking: false, moveDuration: 2 },
  ella: { x: 31, y: 76, facing: 1, walking: false, moveDuration: 2 },
  pammy: { x: 46, y: 86, facing: 1, walking: false, moveDuration: 2 },
  bows: { x: 61, y: 78, facing: -1, walking: false, moveDuration: 2 },
  chubs: { x: 75, y: 86, facing: -1, walking: false, moveDuration: 2 },
  snowy: { x: 86, y: 77, facing: -1, walking: false, moveDuration: 2 },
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
  heartsPerTap,
  hasSnacks,
  hungryIds,
  tummyLevels,
  selectedTummy,
  onStepPlushie,
  onCareInteract,
}: PlushieRoomSceneProps) {
  const [actors, setActors] = useState<Record<PlushieId, RoamActor>>(INITIAL_ACTORS);
  const [needs, setNeeds] = useState<Partial<Record<PlushieId, 'cuddle' | 'snack'>>>({});
  const [hopCounts, setHopCounts] = useState<Partial<Record<PlushieId, number>>>({});
  const [popups, setPopups] = useState<HeartPopup[]>([]);
  const [activeQuip, setActiveQuip] = useState<{ id: PlushieId; text: string; key: number } | null>(
    null,
  );
  const [showFeedBurst, setShowFeedBurst] = useState(false);

  const quipTimerRef = useRef<number | null>(null);
  const feedTimerRef = useRef<number | null>(null);
  const walkTimersRef = useRef<Partial<Record<PlushieId, number>>>({});
  const popupTimersRef = useRef<number[]>([]);
  const hasSnacksRef = useRef(hasSnacks);
  hasSnacksRef.current = hasSnacks;
  const hungryIdsRef = useRef<Set<PlushieId>>(new Set(hungryIds));
  hungryIdsRef.current = new Set(hungryIds);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const tapSeqRef = useRef(0);

  const sleeping = mood === 'napping';
  const theme = getRoomThemeInfo(petState.room_theme);
  const activeDecor = new Set(petState.room_decor ?? ['fairy_lights', 'cozy_rug']);
  const tod = getTimeOfDayBucket(new Date().getHours());
  const sky = skyGradient(tod, sleeping);
  const isDarkTheme = theme.id === 'starlight_attic' || sleeping;

  useEffect(() => {
    const walkTimers = walkTimersRef.current;
    const popupTimers = popupTimersRef.current;
    return () => {
      if (quipTimerRef.current !== null) window.clearTimeout(quipTimerRef.current);
      if (feedTimerRef.current !== null) window.clearTimeout(feedTimerRef.current);
      for (const timer of Object.values(walkTimers)) {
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
    if (feedTimerRef.current !== null) window.clearTimeout(feedTimerRef.current);
    feedTimerRef.current = window.setTimeout(() => setShowFeedBurst(false), 1200);
  }, [feedBurstKey]);

  // Autonomous roaming engine (paused when napping, in Close-Up, or reduced-motion)
  useEffect(() => {
    if (viewMode !== 'group' || sleeping || prefersReducedMotion()) return;

    const interval = window.setInterval(() => {
      setActors((prev) => {
        const idleIds = PLUSHIE_ROSTER.map((p) => p.id).filter((id) => !prev[id].walking);
        if (idleIds.length === 0) return prev;

        const moveCount = Math.random() < 0.45 && idleIds.length >= 2 ? 2 : 1;
        const next: Record<PlushieId, RoamActor> = { ...prev };

        for (let m = 0; m < moveCount; m += 1) {
          const pickIdx = Math.floor(Math.random() * idleIds.length);
          const id = idleIds.splice(pickIdx, 1)[0];
          const curr = next[id];
          if (!curr) continue;

          // Try up to 10 spots to keep natural personal space
          let chosenX = curr.x;
          let chosenY = curr.y;
          let found = false;

          for (let attempt = 0; attempt < 10; attempt += 1) {
            const onCouch = Math.random() < 0.34;
            const nx = onCouch ? 16 + Math.random() * 68 : 12 + Math.random() * 76;
            const ny = onCouch ? 58 + Math.random() * 3.5 : 72 + Math.random() * 17;

            const tooClose = PLUSHIE_ROSTER.some((other) => {
              if (other.id === id) return false;
              const o = next[other.id];
              return Math.hypot((nx - o.x) * 0.9, (ny - o.y) * 1.4) < 13;
            });
            if (!tooClose) {
              chosenX = nx;
              chosenY = ny;
              found = true;
              break;
            }
          }

          if (!found) continue;
          const dist = Math.hypot(chosenX - curr.x, chosenY - curr.y);
          const duration = Math.min(3.1, Math.max(1.6, 1.3 + dist * 0.04));

          next[id] = {
            x: chosenX,
            y: chosenY,
            facing: chosenX < curr.x ? -1 : 1,
            walking: true,
            moveDuration: duration,
          };

          const existingTimer = walkTimersRef.current[id];
          if (typeof existingTimer === 'number') window.clearTimeout(existingTimer);
          walkTimersRef.current[id] = window.setTimeout(() => {
            setActors((latest) => ({
              ...latest,
              [id]: { ...latest[id], walking: false },
            }));
          }, Math.round(duration * 1000) + 60);
        }

        return next;
      });
    }, 2100);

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
    }, 900);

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
    }, 4200);

    return () => {
      window.clearTimeout(seedTimer);
      window.clearInterval(spawner);
    };
  }, [sleeping]);

  const handleKidTap = (id: PlushieId) => {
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

    const result = onCareInteract({ id, kind });
    const awarded = result?.heartsAwarded ?? heartsPerTap;
    const quipText = result?.customQuip ?? pickPlushieQuip(id, seq);

    setHopCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    setPopups((prev) => [...prev.slice(-7), { key: seq, id, amount: awarded, kind }]);

    const popTimer = window.setTimeout(() => {
      setPopups((curr) => curr.filter((p) => p.key !== seq));
    }, 960);
    popupTimersRef.current.push(popTimer);

    setActiveQuip({ id, text: quipText, key: seq });
    if (quipTimerRef.current !== null) window.clearTimeout(quipTimerRef.current);
    quipTimerRef.current = window.setTimeout(() => {
      setActiveQuip((curr) => (curr?.key === seq ? null : curr));
    }, 2400);
  };

  const handleStageTouchStart = (e: React.TouchEvent) => {
    if (viewMode !== 'closeup') return;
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
      onStepPlushie(dx < 0 ? 1 : -1);
    }
  };

  const selectedInfo = getPlushieInfo(selectedId);
  const selectedIndex = Math.max(
    0,
    PLUSHIE_ROSTER.findIndex((p) => p.id === selectedId),
  );

  const renderPlushieContent = (id: PlushieId, size: number, staggerIdx: number) => {
    const isSelected = id === selectedId;
    const hopCount = hopCounts[id] ?? 0;
    const outfitId = getPlushieOutfit(petState, id);
    const info = getPlushieInfo(id);
    const actor = actors[id];
    const activeNeed = needs[id];
    const kidPopups = popups.filter((p) => p.id === id);

    return (
      <motion.button
        key={`${id}-${hopCount}-${showFeedBurst ? feedBurstKey : 0}`}
        type="button"
        className={`room-plushie-btn ${isSelected ? 'is-selected' : ''} ${sleeping ? 'asleep' : 'alive'}`}
        aria-label={
          activeNeed === 'cuddle'
            ? `Cuddle ${info.name} for bonus hearts`
            : activeNeed === 'snack'
              ? `Feed ${info.name}`
              : `Pet ${info.name}`
        }
        initial={false}
        animate={
          showFeedBurst
            ? { y: [0, -14, 0, -7, 0], rotate: [0, -4, 4, 0] }
            : hopCount > 0
              ? { y: [0, -13, 0], rotate: [0, -5, 4, 0] }
              : { y: 0, rotate: 0 }
        }
        transition={
          showFeedBurst
            ? { duration: 0.72, delay: staggerIdx * 0.045, ease: 'easeOut' }
            : { duration: 0.42, ease: 'easeOut' }
        }
        whileTap={{ scale: 0.9 }}
        onClick={() => handleKidTap(id)}
      >
        {/* Floating request bubble (never flipped with sprite) */}
        {!sleeping && activeNeed && (
          <span
            className={`room-need-bubble ${activeNeed}`}
            aria-hidden="true"
          >
            {activeNeed === 'cuddle' ? (
              <Heart size={12} fill="currentColor" strokeWidth={2.2} />
            ) : (
              <Cookie size={12} strokeWidth={2.2} />
            )}
          </span>
        )}

        {/* Rising +N ❤️ popups (never flipped with sprite) */}
        <AnimatePresence>
          {kidPopups.map((popup) => (
            <motion.span
              key={popup.key}
              className={`room-heart-float ${popup.kind !== 'cuddle' ? 'bonus' : ''}`}
              initial={{ opacity: 0, y: 4, scale: 0.7 }}
              animate={{ opacity: [0, 1, 1, 0], y: -28, scale: 1.06 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.92, ease: 'easeOut' }}
              aria-hidden="true"
            >
              +{popup.amount} <Heart size={10} fill="currentColor" strokeWidth={2} />
            </motion.span>
          ))}
        </AnimatePresence>

        {/* Inner sprite handles facing flip & waddle walk animation */}
        <span
          className={`room-plushie-sprite ${actor?.walking && viewMode === 'group' && !sleeping ? 'is-walking' : ''}`}
          style={{
            transform: viewMode === 'group' ? `scaleX(${actor?.facing ?? 1})` : 'none',
          }}
        >
          <PlushieArt id={id} size={size} sleeping={sleeping} outfitId={outfitId} />
        </span>

        {/* Subtle multi-level tummy indicator in group view (never flipped) */}
        {viewMode === 'group' && !sleeping && (() => {
          const lvl = tummyLevels[id] ?? 0;
          if (lvl === 0) {
            return (
              <span className="room-hungry-dot" aria-label="Hungry (0/3)">
                <Cookie size={9} strokeWidth={2.5} aria-hidden="true" />
              </span>
            );
          }
          if (lvl === 1 || lvl === 2) {
            return (
              <span
                className="room-tummy-dots"
                aria-label={`Tummy ${lvl} of 3`}
              >
                {[1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    className={`room-tummy-dot ${idx <= lvl ? (lvl === 1 ? 'low' : 'mid') : ''}`}
                  />
                ))}
              </span>
            );
          }
          return null;
        })()}
      </motion.button>
    );
  };

  return (
    <div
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

      {/* Back-wall SVG architecture & decor props (matched 360x272 aspect so nothing crops) */}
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
        </defs>

        {/* Baseboard molding */}
        <rect x="0" y="159" width="360" height="7" fill={theme.palette.benchEdge} opacity="0.28" />

        {/* Window centered on back wall */}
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
          <rect x="-5" y="66" width="98" height="6" rx="3" fill={isDarkTheme ? '#6B6275' : '#DEC8B6'} />
        </g>

        {/* Polaroid wall shelf (upper-right wall) */}
        {activeDecor.has('bookshelf') && (
          <g transform="translate(246, 30)">
            <rect x="0" y="26" width="74" height="6" rx="3" fill="#B68B6B" />
            <rect x="8" y="10" width="8" height="16" rx="1.5" fill="#D66E63" />
            <rect x="17" y="6" width="7" height="20" rx="1.5" fill="#5F8D6E" />
            <rect x="25" y="12" width="9" height="14" rx="1.5" fill="#E3AA4B" />
            <rect x="44" y="3" width="20" height="23" rx="2" fill="#FFFFFF" stroke="#E0D2C5" strokeWidth="1" />
            <rect x="47" y="6" width="14" height="14" rx="1" fill="#F2CFC6" />
          </g>
        )}

        {/* Record player on right wall floating vinyl shelf */}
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

        {/* Potted monstera plant on a tall mid-century oak stand */}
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

        {/* Fairy lights strung along top ceiling */}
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

        {/* Cozy bench behind roaming couch sitters (group mode only) */}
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

        {/* Woven oval rug on floor */}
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
      </svg>

      {/* Sleeping zzz indicator */}
      {sleeping && (
        <span className="zzz-float" aria-hidden="true">
          z z
        </span>
      )}

      {/* Feed cookie burst */}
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

      {/* Personality speech bubble */}
      <div className="room-overlay-center top">
        <AnimatePresence mode="wait">
          {activeQuip && (
            <motion.div
              key={activeQuip.key}
              className="room-speech-bubble"
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.95 }}
              transition={{ duration: 0.18 }}
            >
              <strong>{getPlushieInfo(activeQuip.id).name}:</strong> {activeQuip.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Roaming Plushie Actors */}
      {viewMode === 'group' ? (
        <div className="room-roam-layer">
          {PLUSHIE_ROSTER.map((kid, idx) => {
            const actor = actors[kid.id];
            const size = actor.y < 68 ? 50 : 54;
            return (
              <div
                key={kid.id}
                className="room-roam-actor"
                style={{
                  left: `${actor.x}%`,
                  top: `${actor.y}%`,
                  zIndex: Math.round(actor.y),
                  transitionDuration: `${actor.moveDuration}s`,
                }}
              >
                {renderPlushieContent(kid.id, size, idx)}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <button
            type="button"
            className="closeup-nav-btn left"
            aria-label="Previous plushie"
            onClick={() => onStepPlushie(-1)}
          >
            <ChevronLeft size={22} strokeWidth={2.3} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="closeup-nav-btn right"
            aria-label="Next plushie"
            onClick={() => onStepPlushie(1)}
          >
            <ChevronRight size={22} strokeWidth={2.3} aria-hidden="true" />
          </button>

          <div className="room-closeup-layer">
            <motion.div
              key={selectedId}
              initial={{ opacity: 0.4, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {renderPlushieContent(selectedId, 168, 0)}
            </motion.div>
          </div>

          <div className="closeup-nameplate">
            <div className="closeup-name-main">
              <strong>{selectedInfo.name}</strong>
              <span className="closeup-species">{selectedInfo.species}</span>
              <span className="closeup-counter">{selectedIndex + 1}/{PLUSHIE_ROSTER.length}</span>
            </div>

            <div className="closeup-tummy-wrap">
              <div className="tummy-meter" role="meter" aria-valuemin={0} aria-valuemax={3} aria-valuenow={selectedTummy.level} aria-label={`${selectedInfo.name} tummy fullness`}>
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
        </>
      )}

      {/* Low wooden tea table with two steaming mugs (foreground center) */}
      {activeDecor.has('tea_table') && viewMode === 'group' && (
        <svg className="room-tea-foreground" viewBox="0 0 84 30" aria-hidden="true">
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
        </svg>
      )}

      {/* Visit countdown suitcase */}
      {packingStage > 0 && (
        <div className="room-suitcase-wrap">
          <SuitcaseArt stage={packingStage as 1 | 2 | 3} />
        </div>
      )}
    </div>
  );
}
