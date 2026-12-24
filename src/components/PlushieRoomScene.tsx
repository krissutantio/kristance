import { useEffect, useRef, useState } from 'react';
import { Cookie, Heart } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getPlushieInfo,
  getPlushieOutfit,
  getRoomThemeInfo,
  getTimeOfDayBucket,
  pickPlushieQuip,
  type PlushieId,
  type TimeOfDayBucket,
} from '../lib/petLogic';
import type { PetStateRow } from '../lib/supabase';
import { PlushieArt, SuitcaseArt } from './PlushieArt';

interface PlushieRoomSceneProps {
  petState: PetStateRow;
  mood: 'happy' | 'napping' | 'packing';
  packingStage: 0 | 1 | 2 | 3;
  viewMode: 'group' | 'closeup';
  selectedId: PlushieId;
  feedBurstKey: number;
  onTapPlushie: (id: PlushieId) => void;
}

const BACK_ROW: PlushieId[] = ['rogers', 'charles', 'ella', 'lanabelle', 'miffy'];
const FRONT_ROW: PlushieId[] = ['ellie', 'pammy', 'bows', 'chubs', 'snowy'];

function skyGradient(tod: TimeOfDayBucket, sleeping: boolean): { top: string; bot: string } {
  if (sleeping || tod === 'night') return { top: '#1E2744', bot: '#3A4670' };
  if (tod === 'morning') return { top: '#9AD0EC', bot: '#FCE4B8' };
  if (tod === 'evening') return { top: '#E99B87', bot: '#F8D49B' };
  return { top: '#8EC5EA', bot: '#D7EDF9' };
}

export function PlushieRoomScene({
  petState,
  mood,
  packingStage,
  viewMode,
  selectedId,
  feedBurstKey,
  onTapPlushie,
}: PlushieRoomSceneProps) {
  const [hopCounts, setHopCounts] = useState<Partial<Record<PlushieId, number>>>({});
  const [activeQuip, setActiveQuip] = useState<{ id: PlushieId; text: string; key: number } | null>(
    null,
  );
  const [burstHeart, setBurstHeart] = useState<{ id: PlushieId; key: number } | null>(null);
  const [showFeedBurst, setShowFeedBurst] = useState(false);
  const quipTimerRef = useRef<number | null>(null);
  const feedTimerRef = useRef<number | null>(null);
  const tapSeqRef = useRef(0);

  const sleeping = mood === 'napping';
  const theme = getRoomThemeInfo(petState.room_theme);
  const activeDecor = new Set(petState.room_decor ?? ['fairy_lights', 'cozy_rug']);
  const tod = getTimeOfDayBucket(new Date().getHours());
  const sky = skyGradient(tod, sleeping);
  const isDarkTheme = theme.id === 'starlight_attic' || sleeping;

  useEffect(() => {
    return () => {
      if (quipTimerRef.current !== null) window.clearTimeout(quipTimerRef.current);
      if (feedTimerRef.current !== null) window.clearTimeout(feedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (feedBurstKey <= 0) return;
    setShowFeedBurst(true);
    if (feedTimerRef.current !== null) window.clearTimeout(feedTimerRef.current);
    feedTimerRef.current = window.setTimeout(() => setShowFeedBurst(false), 1200);
  }, [feedBurstKey]);

  const handleKidTap = (id: PlushieId) => {
    tapSeqRef.current += 1;
    const seq = tapSeqRef.current;

    setHopCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    setBurstHeart({ id, key: seq });
    setActiveQuip({
      id,
      text: pickPlushieQuip(id, seq),
      key: seq,
    });

    if (quipTimerRef.current !== null) window.clearTimeout(quipTimerRef.current);
    quipTimerRef.current = window.setTimeout(() => {
      setActiveQuip((curr) => (curr?.key === seq ? null : curr));
    }, 2400);

    onTapPlushie(id);
  };

  const renderPlushieActor = (id: PlushieId, size: number, staggerIdx: number) => {
    const isSelected = id === selectedId;
    const hopCount = hopCounts[id] ?? 0;
    const outfitId = getPlushieOutfit(petState, id);
    const info = getPlushieInfo(id);
    const hasHeart = burstHeart?.id === id;

    return (
      <motion.button
        key={`${id}-${hopCount}-${showFeedBurst ? feedBurstKey : 0}`}
        type="button"
        className={`room-plushie-btn ${isSelected ? 'is-selected' : ''} ${sleeping ? 'asleep' : 'alive'}`}
        aria-label={`Pet ${info.name}`}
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
        <AnimatePresence>
          {hasHeart && (
            <motion.span
              key={burstHeart!.key}
              className="room-mini-heart"
              initial={{ opacity: 0, y: 6, scale: 0.6 }}
              animate={{ opacity: [0, 1, 0], y: -22, scale: 1.1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.85, ease: 'easeOut' }}
              aria-hidden="true"
            >
              <Heart size={15} fill="currentColor" strokeWidth={2} />
            </motion.span>
          )}
        </AnimatePresence>
        <PlushieArt id={id} size={size} sleeping={sleeping} outfitId={outfitId} />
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
    >
      {/* Dim cozy overlay when napping */}
      {sleeping && <div className="room-nap-tint" aria-hidden="true" />}

      {/* Back-wall SVG architecture & decor props */}
      <svg
        className="room-backdrop-svg"
        viewBox="0 0 360 220"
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
        <rect x="0" y="126" width="360" height="7" fill={theme.palette.benchEdge} opacity="0.28" />

        {/* Window centered on back wall */}
        <g transform="translate(132, 22)">
          <rect
            x="0"
            y="0"
            width="96"
            height="72"
            rx="10"
            fill={`url(#roomSky-${tod}-${sleeping ? 'n' : 'd'})`}
            stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'}
            strokeWidth="4"
          />
          {tod === 'night' || sleeping ? (
            <g>
              <circle cx="68" cy="22" r="9" fill="#FBE8A6" />
              <circle cx="72" cy="19" r="8" fill={sky.top} />
              <circle cx="24" cy="20" r="1.6" fill="#FFFFFF" opacity="0.85" />
              <circle cx="42" cy="14" r="1.2" fill="#FFFFFF" opacity="0.7" />
              <circle cx="30" cy="40" r="1.1" fill="#FFFFFF" opacity="0.65" />
              <circle cx="76" cy="44" r="1.4" fill="#FFFFFF" opacity="0.75" />
            </g>
          ) : (
            <g>
              <circle
                cx={tod === 'morning' ? 28 : tod === 'evening' ? 66 : 48}
                cy={tod === 'evening' ? 44 : 24}
                r={tod === 'evening' ? 11 : 9}
                fill={tod === 'evening' ? '#FFE29A' : '#FFF1B8'}
              />
              <ellipse cx="34" cy="46" rx="14" ry="6" fill="#FFFFFF" opacity="0.65" />
              <ellipse cx="44" cy="43" rx="10" ry="6" fill="#FFFFFF" opacity="0.65" />
            </g>
          )}
          {/* Window panes */}
          <line
            x1="48"
            y1="2"
            x2="48"
            y2="70"
            stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'}
            strokeWidth="2.5"
          />
          <line
            x1="2"
            y1="38"
            x2="94"
            y2="38"
            stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'}
            strokeWidth="2.5"
          />
          {/* Window sill */}
          <rect x="-5" y="70" width="106" height="6" rx="3" fill={isDarkTheme ? '#6B6275' : '#DEC8B6'} />
        </g>

        {/* Polaroid wall shelf */}
        {activeDecor.has('bookshelf') && (
          <g transform="translate(26, 48)">
            <rect x="0" y="34" width="76" height="7" rx="3" fill="#B68B6B" />
            {/* Tiny books */}
            <rect x="8" y="16" width="8" height="18" rx="1.5" fill="#D66E63" />
            <rect x="17" y="12" width="7" height="22" rx="1.5" fill="#5F8D6E" />
            <rect x="25" y="18" width="9" height="16" rx="1.5" fill="#E3AA4B" />
            {/* Tiny framed Polaroid */}
            <rect x="44" y="8" width="22" height="26" rx="2" fill="#FFFFFF" stroke="#E0D2C5" strokeWidth="1" />
            <rect x="47" y="11" width="16" height="16" rx="1" fill="#F2CFC6" />
          </g>
        )}

        {/* Record player on right wall table */}
        {activeDecor.has('record_player') && (
          <g transform="translate(262, 72)">
            {/* Side stand */}
            <rect x="6" y="38" width="58" height="24" rx="4" fill="#B88E6F" />
            <line x1="12" y1="62" x2="10" y2="74" stroke="#8C674E" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="58" y1="62" x2="60" y2="74" stroke="#8C674E" strokeWidth="3.5" strokeLinecap="round" />
            {/* Turntable body */}
            <rect x="10" y="24" width="50" height="16" rx="4" fill="#E7C8B5" stroke="#B68B6B" strokeWidth="1.5" />
            <ellipse cx="30" cy="27" rx="14" ry="5" fill="#2A2422" />
            <ellipse cx="30" cy="27" rx="4" ry="1.6" fill="#D66E63" />
            <circle cx="51" cy="32" r="2.2" fill="#6F564A" />
            {/* Floating music note */}
            {!sleeping && (
              <g className="room-music-note" fill={isDarkTheme ? '#F6D48A' : '#B9645B'}>
                <text x="50" y="14" fontSize="14" fontWeight="700">♪</text>
              </g>
            )}
          </g>
        )}

        {/* Potted monstera plant on left */}
        {activeDecor.has('potted_plant') && (
          <g transform="translate(10, 96)">
            <path d="M18 32 C10 18 12 8 20 8 C24 14 23 24 22 32 Z" fill="#6A9A6E" />
            <path d="M22 32 C22 18 30 6 38 10 C38 20 30 28 26 32 Z" fill="#528258" />
            <path d="M16 32 C4 26 2 18 8 15 C14 18 18 26 20 32 Z" fill="#7AAE7E" />
            <path d="M10 32 L34 32 L30 56 L14 56 Z" fill="#C97E67" />
            <rect x="8" y="29" width="28" height="6" rx="2.5" fill="#B56A54" />
          </g>
        )}

        {/* Fairy lights strung along top ceiling */}
        {activeDecor.has('fairy_lights') && (
          <g>
            <path
              d="M0 10 Q90 36 180 12 Q270 36 360 10"
              fill="none"
              stroke={isDarkTheme ? '#8E8398' : '#A9927E'}
              strokeWidth="1.5"
            />
            {[
              [34, 21],
              [78, 25],
              [126, 22],
              [180, 14],
              [234, 22],
              [282, 25],
              [326, 21],
            ].map(([cx, cy], idx) => (
              <g key={idx} className={sleeping ? '' : 'room-bulb'}>
                <circle cx={cx} cy={cy} r="7" fill="#FFE08C" opacity={isDarkTheme ? 0.36 : 0.25} />
                <circle cx={cx} cy={cy} r="3.4" fill="#FFF0B8" />
              </g>
            ))}
          </g>
        )}

        {/* Cozy bench behind back plushie row (group mode only) */}
        {viewMode === 'group' && (
          <g>
            <rect
              x="28"
              y="108"
              width="304"
              height="40"
              rx="14"
              fill={theme.palette.bench}
              stroke={theme.palette.benchEdge}
              strokeWidth="2"
            />
            <rect
              x="22"
              y="130"
              width="316"
              height="16"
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
              cy="188"
              rx={viewMode === 'group' ? 148 : 96}
              ry={viewMode === 'group' ? 25 : 18}
              fill={theme.palette.rugRim}
            />
            <ellipse
              cx="180"
              cy="188"
              rx={viewMode === 'group' ? 138 : 86}
              ry={viewMode === 'group' ? 19 : 13}
              fill={theme.palette.rug}
            />
          </g>
        )}

        {/* Low wooden tea table with two steaming mugs (front bottom center) */}
        {activeDecor.has('tea_table') && viewMode === 'group' && (
          <g transform="translate(148, 189)">
            <ellipse cx="32" cy="14" rx="28" ry="7" fill="#B58B69" />
            <ellipse cx="32" cy="11" rx="28" ry="6.5" fill="#CFA581" />
            {/* Two cozy mugs */}
            <rect x="18" y="3" width="9" height="8" rx="2" fill="#FFFFFF" stroke="#E0CFC1" strokeWidth="1" />
            <rect x="36" y="3" width="9" height="8" rx="2" fill="#F2CFC6" stroke="#D39D92" strokeWidth="1" />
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

      {/* Plushie actors */}
      {viewMode === 'group' ? (
        <div className="room-crew-layers">
          <div className="room-row back">
            {BACK_ROW.map((id, idx) => renderPlushieActor(id, 54, idx))}
          </div>
          <div className="room-row front">
            {FRONT_ROW.map((id, idx) => renderPlushieActor(id, 58, idx + 5))}
          </div>
        </div>
      ) : (
        <div className="room-closeup-layer">
          {renderPlushieActor(selectedId, 146, 0)}
        </div>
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
