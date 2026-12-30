import { motion } from 'motion/react';
import { BookHeart, CalendarHeart, PawPrint, Video } from 'lucide-react';
import { playCozyTap } from '../lib/cozyAudio';

export type AppTab = 'today' | 'pets' | 'together' | 'memories';

interface BottomTabBarProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
  activityDots?: Partial<Record<AppTab, 'live' | 'new'>>;
}

const TAB_ITEMS: Array<{ id: AppTab; label: string; Icon: typeof Video }> = [
  { id: 'today', label: 'Today', Icon: Video },
  { id: 'pets', label: 'Plushies', Icon: PawPrint },
  { id: 'together', label: 'Together', Icon: CalendarHeart },
  { id: 'memories', label: 'Memories', Icon: BookHeart },
];

export function BottomTabBar({ activeTab, onChange, activityDots }: BottomTabBarProps) {
  return (
    <nav className="ios-tabbar" aria-label="Primary navigation">
      {TAB_ITEMS.map(({ id, label, Icon }) => {
        const active = activeTab === id;
        const dot = !active ? activityDots?.[id] : undefined;
        return (
          <button
            key={id}
            type="button"
            className={`tab-item ${active ? 'active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              if (!active) {
                playCozyTap();
                onChange(id);
              }
            }}
          >
            <span className="tab-icon-wrap" aria-hidden="true">
              {active && (
                <motion.span
                  layoutId="bottom-tab-pill"
                  className="tab-active-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 34, mass: 0.78 }}
                />
              )}
              <Icon
                size={21}
                strokeWidth={active ? 2.25 : 1.85}
                style={{ position: 'relative', zIndex: 1 }}
              />
              {dot && <span className={`tab-activity-dot is-${dot}`} aria-hidden="true" />}
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
