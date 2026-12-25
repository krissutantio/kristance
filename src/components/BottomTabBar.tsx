import { CalendarHeart, PawPrint, Shirt, User, Video } from 'lucide-react';

export type AppTab = 'today' | 'ootd' | 'pets' | 'visit' | 'you';

interface BottomTabBarProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

const TAB_ITEMS: Array<{ id: AppTab; label: string; Icon: typeof Video }> = [
  { id: 'today', label: 'Today', Icon: Video },
  { id: 'ootd', label: 'OOTD', Icon: Shirt },
  { id: 'pets', label: 'Pets', Icon: PawPrint },
  { id: 'visit', label: 'Visit', Icon: CalendarHeart },
  { id: 'you', label: 'You', Icon: User },
];

export function BottomTabBar({ activeTab, onChange }: BottomTabBarProps) {
  return (
    <nav className="ios-tabbar" aria-label="Primary navigation">
      {TAB_ITEMS.map(({ id, label, Icon }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            className={`tab-item ${active ? 'active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onChange(id)}
          >
            <span className="tab-icon-wrap" aria-hidden="true">
              <Icon size={21} strokeWidth={active ? 2.25 : 1.85} />
            </span>
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
