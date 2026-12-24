export type AppTab = 'today' | 'ootd' | 'pets' | 'visit' | 'you';

interface BottomTabBarProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

export function BottomTabBar({ activeTab, onChange }: BottomTabBarProps) {
  return (
    <nav className="ios-tabbar" aria-label="Primary navigation">
      <button
        type="button"
        className={`tab-item ${activeTab === 'today' ? 'active' : ''}`}
        aria-current={activeTab === 'today' ? 'page' : undefined}
        onClick={() => onChange('today')}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="14" height="14" rx="3" />
          <path d="M17 10l4-2.5v9L17 14" />
        </svg>
        <span>Today</span>
      </button>

      <button
        type="button"
        className={`tab-item ${activeTab === 'ootd' ? 'active' : ''}`}
        aria-current={activeTab === 'ootd' ? 'page' : undefined}
        onClick={() => onChange('ootd')}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 5l4-2 4 2 4 3-2 4-2-1v9H8v-9l-2 1-2-4 4-3z" />
        </svg>
        <span>OOTD</span>
      </button>

      <button
        type="button"
        className={`tab-item ${activeTab === 'pets' ? 'active' : ''}`}
        aria-current={activeTab === 'pets' ? 'page' : undefined}
        onClick={() => onChange('pets')}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="8" cy="9" r="2" />
          <circle cx="16" cy="9" r="2" />
          <circle cx="12" cy="6.5" r="2" />
          <path d="M12 12c-3 0-5 2-5 4.2C7 18 8.6 19 10.5 19c.7 0 1-.3 1.5-.3s.8.3 1.5.3c1.9 0 3.5-1 3.5-2.8C17 14 15 12 12 12z" />
        </svg>
        <span>Pets</span>
      </button>

      <button
        type="button"
        className={`tab-item ${activeTab === 'visit' ? 'active' : ''}`}
        aria-current={activeTab === 'visit' ? 'page' : undefined}
        onClick={() => onChange('visit')}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M16 3v4M8 3v4M3 10h18" />
          <path d="M12 17.5s-2.5-1.5-2.5-3.2c0-.8.6-1.3 1.3-1.3.5 0 .9.3 1.2.7.3-.4.7-.7 1.2-.7.7 0 1.3.5 1.3 1.3 0 1.7-2.5 3.2-2.5 3.2z" />
        </svg>
        <span>Visit</span>
      </button>

      <button
        type="button"
        className={`tab-item ${activeTab === 'you' ? 'active' : ''}`}
        aria-current={activeTab === 'you' ? 'page' : undefined}
        onClick={() => onChange('you')}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c1.5-3.2 4-4.5 7-4.5s5.5 1.3 7 4.5" />
        </svg>
        <span>You</span>
      </button>
    </nav>
  );
}
