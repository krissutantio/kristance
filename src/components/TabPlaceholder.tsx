const PLUSHIE_CREW = [
  'Rogers',
  'Ellie',
  'Chubs',
  'Snowy',
  'Miffy',
  'Ella',
  'Charles',
  'Pammy',
  'Lanabelle',
  'Bows',
];

interface TabPlaceholderProps {
  tab: 'ootd' | 'pets' | 'visit';
}

export function TabPlaceholder({ tab }: TabPlaceholderProps) {
  if (tab === 'ootd') {
    return (
      <section className="card tab-placeholder">
        <div className="tab-placeholder-icon" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 5l4-2 4 2 4 3-2 4-2-1v9H8v-9l-2 1-2-4 4-3z" />
          </svg>
        </div>
        <h2 className="card-title">Outfit of the Day</h2>
        <p className="card-desc">
          Side-by-side daily outfit photos, emoji &amp; short-note reactions, and your private favorites calendar arrive in <strong>Step 4</strong>.
        </p>
        <span className="badge badge-soft">Regular photos: 30 days · Starred: kept encrypted</span>
      </section>
    );
  }

  if (tab === 'pets') {
    return (
      <section className="card tab-placeholder">
        <div className="tab-placeholder-icon" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="8" cy="9" r="2" />
            <circle cx="16" cy="9" r="2" />
            <circle cx="12" cy="6.5" r="2" />
            <path d="M12 12c-3 0-5 2-5 4.2C7 18 8.6 19 10.5 19c.7 0 1-.3 1.5-.3s.8.3 1.5.3c1.9 0 3.5-1 3.5-2.8C17 14 15 12 12 12z" />
          </svg>
        </div>
        <h2 className="card-title">Your Plushie Crew</h2>
        <p className="card-desc">
          Your 10 stuffed animal kids will hang out here together, earn snacks &amp; outfits, nap gently, and pack a suitcase before visits — arriving in <strong>Step 5</strong>.
        </p>
        <div className="crew-pills">
          {PLUSHIE_CREW.map((name) => (
            <span key={name} className="crew-pill">
              {name}
            </span>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="card tab-placeholder">
      <div className="tab-placeholder-icon" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M16 3v4M8 3v4M3 10h18" />
          <path d="M12 17.5s-2.5-1.5-2.5-3.2c0-.8.6-1.3 1.3-1.3.5 0 .9.3 1.2.7.3-.4.7-.7 1.2-.7.7 0 1.3.5 1.3 1.3 0 1.7-2.5 3.2-2.5 3.2z" />
        </svg>
      </div>
      <h2 className="card-title">Countdown &amp; Shared List</h2>
      <p className="card-desc">
        Your time-zone-accurate countdown to the next visit plus your encrypted checklist of things to do together arrive in <strong>Step 4</strong>.
      </p>
      <span className="badge badge-soft">Synced in real time for both time zones</span>
    </section>
  );
}
