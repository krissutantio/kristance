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
        viewBox="0 0 360 236"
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
        <rect x="0" y="138" width="360" height="7" fill={theme.palette.benchEdge} opacity="0.28" />

        {/* Window centered on back wall */}
        <g transform="translate(136, 26)">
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
          {/* Window panes */}
          <line
            x1="44"
            y1="2"
            x2="44"
            y2="66"
            stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'}
            strokeWidth="2.5"
          />
          <line
            x1="2"
            y1="35"
            x2="86"
            y2="35"
            stroke={isDarkTheme ? '#7B7487' : '#CBB4A2'}
            strokeWidth="2.5"
          />
          {/* Window sill */}
          <rect x="-5" y="66" width="98" height="6" rx="3" fill={isDarkTheme ? '#6B6275' : '#DEC8B6'} />
        </g>

        {/* Polaroid wall shelf (upper-right wall) */}
        {activeDecor.has('bookshelf') && (
          <g transform="translate(246, 30)">
            <rect x="0" y="26" width="74" height="6" rx="3" fill="#B68B6B" />
            {/* Tiny books */}
            <rect x="8" y="10" width="8" height="16" rx="1.5" fill="#D66E63" />
            <rect x="17" y="6" width="7" height="20" rx="1.5" fill="#5F8D6E" />
            <rect x="25" y="12" width="9" height="14" rx="1.5" fill="#E3AA4B" />
            {/* Tiny framed Polaroid */}
            <rect x="44" y="3" width="20" height="23" rx="2" fill="#FFFFFF" stroke="#E0D2C5" strokeWidth="1" />
            <rect x="47" y="6" width="14" height="14" rx="1" fill="#F2CFC6" />
          </g>
        )}

        {/* Record player on right wall floating vinyl shelf */}
        {activeDecor.has('record_player') && (
          <g transform="translate(242, 72)">
            {/* Floating oak vinyl shelf */}
            <rect x="0" y="22" width="68" height="7" rx="3" fill="#B88E6F" />
            {/* Turntable body */}
            <rect x="9" y="8" width="50" height="14" rx="3.5" fill="#E7C8B5" stroke="#B68B6B" strokeWidth="1.5" />
            <ellipse cx="28" cy="11" rx="13" ry="4.5" fill="#2A2422" />
            <ellipse cx="28" cy="11" rx="3.5" ry="1.4" fill="#D66E63" />
            {/* Tonearm & knob */}
            <line x1="48" y1="9" x2="38" y2="12" stroke="#6F564A" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="51" cy="16" r="2.2" fill="#6F564A" />
            {/* Floating music note */}
            {!sleeping && (
              <g className="room-music-note" fill={isDarkTheme ? '#F6D48A' : '#B9645B'}>
                <text x="58" y="10" fontSize="13" fontWeight="700">♪</text>
              </g>
            )}
          </g>
        )}

        {/* Potted monstera plant on a tall mid-century oak stand */}
        {activeDecor.has('potted_plant') && (
          <g transform="translate(28, 48)">
            {/* Splayed oak stand legs (rest on floor in closeup, tuck behind couch in group) */}
            <line x1="15" y1="64" x2="10" y2="98" stroke="#9E7454" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="41" y1="64" x2="46" y2="98" stroke="#9E7454" strokeWidth="3.2" strokeLinecap="round" />
            {/* Monstera fronds */}
            <path d="M26 37 C22 18 12 8 6 12 C4 20 14 31 24 37 Z" fill="#528258" />
            <path d="M27 37 C24 14 24 4 32 5 C37 12 34 25 29 37 Z" fill="#6A9A6E" />
            <path d="M30 37 C36 18 46 9 52 14 C53 23 43 32 32 37 Z" fill="#528258" />
            <path d="M24 38 C12 28 2 24 2 30 C4 36 14 39 23 40 Z" fill="#7AAE7E" />
            {/* Subtle monstera veins/cutouts */}
            <path d="M12 16 L22 31 M30 11 L28 32 M46 18 L34 32" stroke="#9EC7A0" strokeWidth="1" strokeLinecap="round" opacity="0.55" />
            {/* Terracotta pot & rim */}
            <path d="M12 38 L44 38 L40 62 L16 62 Z" fill="#C97E67" />
            <rect x="10" y="35" width="36" height="6" rx="2.5" fill="#B56A54" />
            {/* Wooden plant stand cradle */}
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

        {/* Cozy bench behind back plushie row (group mode only) */}
        {viewMode === 'group' && (
          <g>
            <rect
              x="28"
              y="118"
              width="304"
              height="40"
              rx="14"
              fill={theme.palette.bench}
              stroke={theme.palette.benchEdge}
              strokeWidth="2"
            />
            <rect
              x="22"
              y="140"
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
              cy="200"
              rx={viewMode === 'group' ? 148 : 96}
              ry={viewMode === 'group' ? 25 : 18}
              fill={theme.palette.rugRim}
            />
            <ellipse
              cx="180"
              cy="200"
              rx={viewMode === 'group' ? 138 : 86}
              ry={viewMode === 'group' ? 19 : 13}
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

      {/* Low wooden tea table with two steaming mugs (foreground center) */}
      {activeDecor.has('tea_table') && viewMode === 'group' && (
        <svg className="room-tea-foreground" viewBox="0 0 84 30" aria-hidden="true">
          {/* Tiny wooden legs */}
          <line x1="22" y1="21" x2="19" y2="28" stroke="#8F6748" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="62" y1="21" x2="65" y2="28" stroke="#8F6748" strokeWidth="3.2" strokeLinecap="round" />
          {/* Table edge & top */}
          <ellipse cx="42" cy="20" rx="34" ry="7.2" fill="#B58B69" />
          <ellipse cx="42" cy="17" rx="34" ry="6.8" fill="#CFA581" />
          {/* White mug */}
          <rect x="26" y="9" width="10" height="8.5" rx="2.2" fill="#FFFFFF" stroke="#E0CFC1" strokeWidth="1" />
          <path d="M36 11 C39 11 39 15 36 15" fill="none" stroke="#E0CFC1" strokeWidth="1.2" />
          {/* Dusty rose mug */}
          <rect x="48" y="9" width="10" height="8.5" rx="2.2" fill="#F2CFC6" stroke="#D39D92" strokeWidth="1" />
          <path d="M58 11 C61 11 61 15 58 15" fill="none" stroke="#D39D92" strokeWidth="1.2" />
          {/* Gentle steam wisps */}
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
