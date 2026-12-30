import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Heart } from 'lucide-react';
import { playCozyPop } from '../lib/cozyAudio';
import { readOfflineCache } from '../lib/offlineCache';
import {
  PLUSHIE_ROSTER,
  getPlushieOutfit,
  pickPlushieQuip,
} from '../lib/petLogic';
import type { PetStateRow } from '../lib/supabase';
import { getLocalDateString } from '../lib/timeline';
import { PlushieArt } from './PlushieArt';

export type PlushieCameoContext = 'today_empty' | 'ootd' | 'visit' | 'profile';

interface PlushieCameoProps {
  coupleId: string;
  context: PlushieCameoContext;
  partnerName?: string;
  visitDays?: number | null;
  size?: number;
  compact?: boolean;
  sleepingOverride?: boolean;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildContextLine(
  context: PlushieCameoContext,
  kidId: string,
  tapCount: number,
  partnerName?: string,
  visitDays?: number | null,
): string {
  const who = partnerName || 'your person';
  const pools: Record<PlushieCameoContext, string[]> = {
    today_empty: [
      `Keeping watch while ${who} rests!`,
      'Cozy blanket duty: active.',
      'I saved you a warm spot here!',
    ],
    ootd: [
      '10/10 fit check approved!',
      `${who} is gonna love this look!`,
      'Runway ready, cozy edition.',
    ],
    visit:
      typeof visitDays === 'number' && visitDays > 0
        ? [
            `Only ${visitDays} ${visitDays === 1 ? 'day' : 'days'} until hugs!`,
            'My suitcase is already packed!',
            `${visitDays} sleeps till ${who}!`,
          ]
        : [
            'Ready for our next adventure!',
            'Packing snacks just in case!',
            'Best day ever is coming!',
          ],
    profile: [
      pickPlushieQuip(kidId as (typeof PLUSHIE_ROSTER)[number]['id'], tapCount),
      `Hi from all 10 of us!`,
      'Thanks for keeping us cozy.',
    ],
  };

  const lines = pools[context];
  return lines[tapCount % lines.length];
}

export function PlushieCameo({
  coupleId,
  context,
  partnerName,
  visitDays,
  size = 46,
  compact = false,
  sleepingOverride,
}: PlushieCameoProps) {
  const baseIdx = useMemo(
    () => hashSeed(`${coupleId}:${getLocalDateString()}:${context}`) % PLUSHIE_ROSTER.length,
    [coupleId, context],
  );
  const [tapCount, setTapCount] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);
  const [hearts, setHearts] = useState<number[]>([]);
  const timerRef = useRef<number | null>(null);

  const kidIdx = (baseIdx + Math.floor(tapCount / 4)) % PLUSHIE_ROSTER.length;
  const kid = PLUSHIE_ROSTER[kidIdx];
  const petCache = readOfflineCache<PetStateRow>(`pet_state:${coupleId}`);
  const outfitId = petCache ? getPlushieOutfit(petCache, kid.id) : 'none';

  const handleTap = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const nextTap = tapCount + 1;
    setTapCount(nextTap);
    playCozyPop();

    const line = buildContextLine(context, kid.id, nextTap, partnerName, visitDays);
    setBubble(line);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setBubble(null), 2400);

    const heartId = Date.now();
    setHearts((prev) => [...prev.slice(-3), heartId]);
    window.setTimeout(() => {
      setHearts((prev) => prev.filter((id) => id !== heartId));
    }, 820);
  };

  return (
    <div className={`cameo-wrap ${compact ? 'is-compact' : ''} ctx-${context}`}>
      <div className="cameo-bubble-anchor">
        <AnimatePresence>
          {bubble && (
            <motion.div
              key={bubble}
              className="cameo-bubble"
              initial={{ opacity: 0, y: 6, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              role="status"
            >
              <strong>{kid.name}:</strong> {bubble}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <motion.button
        type="button"
        className="cameo-btn"
        aria-label={`Say hi to ${kid.name}`}
        whileTap={{ scale: 0.88, rotate: -6 }}
        animate={tapCount > 0 ? { y: [0, -8, 0] } : undefined}
        transition={{ duration: 0.34, ease: 'easeOut' }}
        onClick={handleTap}
      >
        <span className="cameo-bob">
          <PlushieArt
            id={kid.id}
            size={size}
            sleeping={sleepingOverride ?? context === 'today_empty'}
            outfitId={outfitId}
          />
        </span>

        <AnimatePresence>
          {hearts.map((id, i) => (
            <motion.span
              key={id}
              className="cameo-heart"
              initial={{ opacity: 1, y: 0, x: i % 2 === 0 ? -8 : 8, scale: 0.6 }}
              animate={{ opacity: 0, y: -26, x: i % 2 === 0 ? -14 : 14, scale: 1.05 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.72, ease: 'easeOut' }}
              aria-hidden="true"
            >
              <Heart size={11} fill="currentColor" strokeWidth={2} />
            </motion.span>
          ))}
        </AnimatePresence>
      </motion.button>
    </div>
  );
}
