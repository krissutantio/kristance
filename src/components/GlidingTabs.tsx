import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { playCozyTap } from '../lib/cozyAudio';

export interface GlidingTabOption<T extends string> {
  value: T;
  label: ReactNode;
}

interface GlidingTabsProps<T extends string> {
  options: GlidingTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  ariaLabel: string;
  columns?: 2 | 3 | 4;
  compact?: boolean;
}

/**
 * Native iOS segmented control with spring-gliding active thumb (Motion layoutId).
 */
export function GlidingTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  columns,
  compact = false,
}: GlidingTabsProps<T>) {
  const colCount = columns ?? Math.min(4, Math.max(2, options.length));
  const trackClass =
    colCount === 4 ? 'segmented-4' : colCount === 3 ? 'segmented-3' : 'segmented';

  return (
    <div
      className={`${trackClass} gliding-track ${compact ? 'compact' : ''}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={`seg-btn gliding-btn ${active ? 'active' : ''}`}
            onClick={() => {
              if (!active) {
                playCozyTap();
                onChange(opt.value);
              }
            }}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="gliding-thumb"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }}
              />
            )}
            <span className="gliding-label">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
