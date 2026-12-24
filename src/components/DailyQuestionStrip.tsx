import { ChevronRight, MessageCircleHeart } from 'lucide-react';
import { motion } from 'motion/react';
import type { DailyPrompt, DailyQuestionRevealState } from '../lib/dailyQuestion';

interface DailyQuestionStripProps {
  prompt: DailyPrompt;
  state: DailyQuestionRevealState;
  onOpen: () => void;
}

export function DailyQuestionStrip({
  prompt,
  state,
  onOpen,
}: DailyQuestionStripProps) {
  const badge =
    state === 'partner_only'
      ? { label: 'Reply to reveal', cls: 'badge-amber' }
      : state === 'revealed'
        ? { label: 'Revealed', cls: 'badge-sage' }
        : state === 'mine_only'
          ? { label: 'Waiting...', cls: 'badge-soft' }
          : { label: 'Today', cls: 'badge-soft' };

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.985 }}
      className={`dq-strip ${state === 'partner_only' ? 'needs-reply' : ''}`}
      onClick={onOpen}
    >
      <div className="pulse-strip-main">
        <div className="pulse-strip-top">
          <span className="inline-icon dq-strip-title">
            <MessageCircleHeart size={15} strokeWidth={2.1} aria-hidden="true" />
            <span>Daily Question</span>
          </span>
          <span className={`badge ${badge.cls}`} style={{ fontSize: 11, padding: '2px 8px' }}>
            {badge.label}
          </span>
        </div>
        <div className="dq-strip-prompt">{prompt.text}</div>
      </div>

      <ChevronRight size={18} strokeWidth={2.1} className="pulse-chevron" aria-hidden="true" />
    </motion.button>
  );
}
