interface SetupMissingCardProps {
  onOpenHardwareCheck: () => void;
}

export function SetupMissingCard({ onOpenHardwareCheck }: SetupMissingCardProps) {
  return (
    <div className="ios-app">
      <header className="ios-topbar">
        <div>
          <h1 className="ios-topbar-title">Kristance</h1>
          <p className="ios-topbar-sub">Almost connected</p>
        </div>
      </header>

      <main className="ios-content centered">
        <section className="card">
          <h2 className="card-title">Supabase keys not added yet</h2>
          <p className="card-desc">
            Step 1 is ready to go! Once you create your free Supabase project and add the two public environment variables in Cloudflare Pages, sign-in and pairing will appear right here:
          </p>

          <div className="mono-box">
            VITE_SUPABASE_URL
            <br />
            VITE_SUPABASE_ANON_KEY
          </div>

          <p className="helper-text">
            Follow <strong>docs/SETUP.md</strong> (Step 1 section) for the quick click-by-click guide. Never paste the <code>service_role</code> key anywhere in Cloudflare Pages or GitHub.
          </p>

          <button type="button" className="btn btn-secondary btn-full" onClick={onOpenHardwareCheck}>
            Open Step 0 iPhone Check
          </button>
        </section>
      </main>
    </div>
  );
}
