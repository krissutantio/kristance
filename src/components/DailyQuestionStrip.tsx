import { ChevronRight, Heart, Lock, MailOpen, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import type { DailyPrompt, DailyQuestionRevealState } from '../lib/dailyQuestion';

interface DailyQuestionStripProps {
  prompt: DailyPrompt;
  state: DailyQuestionRevealState;
  partnerName?: string;
  compact?: boolean;
  onOpen: () => void;
}

/**
 * Tactile inline wax-seal envelope card for the Daily Question.
 * Serves as the single calm entry point on Today (no floating overlap).
 */
export function DailyQuestionStrip({
  prompt,
  state,
  partnerName = 'your partner',
  compact = false,
  onOpen,
}: DailyQuestionStripProps) {
  const isReady = state === 'partner_only';
  const isWaiting = state === 'mine_only';
  const isRevealed = state === 'revealed';

  const statusText = isReady
    ? `${partnerName} replied · Tap to unseal`
    : isRevealed
      ? 'Both answered · Read notes'
      : isWaiting
        ? `Sealed until ${partnerName} replies`
        : "Today's question · Write a note";

  const sealClass = isReady
    ? 'ready'
    : isRevealed
      ? 'revealed'
      : isWaiting
        ? 'waiting'
        : 'idle';

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.978 }}
      className={`dq-envelope-card ${sealClass} ${compact ? 'compact' : ''}`}
      onClick={onOpen}
    >
      <span className="dq-envelope-card-flap" aria-hidden="true" />

      <span className={`dq-envelope-seal ${sealClass}`} aria-hidden="true">
        {isReady ? (
          <Heart size={16} fill="currentColor" strokeWidth={1.8} />
        ) : isRevealed ? (
          <MailOpen size={16} strokeWidth={2.1} />
        ) : isWaiting ? (
          <Lock size={14} strokeWidth={2.2} />
        ) : (
          <Sparkles size={15} strokeWidth={2.1} />
        )}
      </span>

      <div className="dq-envelope-card-body">
        <div className="dq-envelope-card-meta">
          <span className="dq-envelope-card-status">{statusText}</span>
        </div>
        <div className="dq-envelope-card-prompt">{prompt.text}</div>
      </div>

      <ChevronRight size={17} strokeWidth={2} className="pulse-chevron" aria-hidden="true" />
    </motion.button>
  );
}
