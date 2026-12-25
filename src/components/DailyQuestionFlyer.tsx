import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { playCozyPop } from '../lib/cozyAudio';
import type { DailyQuestionRevealState } from '../lib/dailyQuestion';
import { Portal } from './Portal';

interface DailyQuestionFlyerProps {
  visible: boolean;
  state: DailyQuestionRevealState;
  partnerName: string;
  onOpen: () => void;
  onDismiss: () => void;
}

/**
 * Playful floating heart-sealed envelope that flies in on Today when the
 * Daily Question is waiting to be opened/answered.
 */
export function DailyQuestionFlyer({
  visible,
  state,
  partnerName,
  onOpen,
  onDismiss,
}: DailyQuestionFlyerProps) {
  const isPartnerReady = state === 'partner_only';
  const label = isPartnerReady ? `${partnerName} replied!` : 'Daily Q';

  return (
    <Portal>
      <AnimatePresence>
        {visible && (
          <motion.div
            className="dq-flyer-anchor"
            initial={{ x: 140, y: -95, rotate: -16, scale: 0.42, opacity: 0 }}
            animate={{
              x: [140, -10, 0],
              y: [-95, 6, 0],
              rotate: [-16, 5, -2],
              scale: [0.42, 1.06, 1],
              opacity: [0, 1, 1],
            }}
            exit={{ scale: 0.65, opacity: 0, y: 18, transition: { duration: 0.18 } }}
            transition={{ duration: 0.85, times: [0, 0.72, 1], ease: [0.22, 1, 0.36, 1] }}
          >
            <button
              type="button"
              className="dq-flyer-dismiss"
              aria-label="Hide envelope reminder"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss();
              }}
            >
              <X size={12} strokeWidth={2.6} aria-hidden="true" />
            </button>

            <motion.button
              type="button"
              className={`dq-flyer-btn ${isPartnerReady ? 'is-ready' : ''}`}
              aria-label={`Open Daily Question: ${label}`}
              whileTap={{ scale: 0.93 }}
              onClick={() => {
                playCozyPop();
                onOpen();
              }}
            >
              <span className="dq-flyer-bob">
                <svg
                  className="dq-flyer-svg"
                  viewBox="0 0 88 64"
                  width="68"
                  height="50"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="dqPaper" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fffdf7" />
                      <stop offset="100%" stopColor="#f5e6cf" />
                    </linearGradient>
                    <linearGradient id="dqFlap" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f8edd8" />
                      <stop offset="100%" stopColor="#ecd7b4" />
                    </linearGradient>
                    <radialGradient id="dqSeal" cx="35%" cy="32%" r="70%">
                      <stop offset="0%" stopColor="#e5766e" />
                      <stop offset="100%" stopColor="#a9332c" />
                    </radialGradient>
                  </defs>

                  <rect
                    x="4"
                    y="6"
                    width="80"
                    height="52"
                    rx="10"
                    fill="url(#dqPaper)"
                    stroke="#dcc29a"
                    strokeWidth="2"
                  />

                  <path
                    d="M8 55 L40 31 Q44 28 48 31 L80 55"
                    fill="none"
                    stroke="#e3cca8"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />

                  <path
                    d="M6 12 Q4 6 12 6 L76 6 Q84 6 82 12 L48 36 Q44 39 40 36 Z"
                    fill="url(#dqFlap)"
                    stroke="#dcc29a"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />

                  <circle cx="44" cy="34" r="12" fill="url(#dqSeal)" />
                  <circle
                    cx="44"
                    cy="34"
                    r="10"
                    fill="none"
                    stroke="rgba(255,244,240,0.38)"
                    strokeWidth="1"
                  />
                  <path
                    d="M44 40.5 C38 36.4 37.5 31.2 40.6 29.8 C42.4 29 43.6 30.2 44 31.4 C44.4 30.2 45.6 29 47.4 29.8 C50.5 31.2 50 36.4 44 40.5 Z"
                    fill="#fff5f2"
                  />
                </svg>
              </span>

              <span className="dq-flyer-pill">{label}</span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </Portal>
  );
}
