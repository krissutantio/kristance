import { useState } from 'react';
import { computeKeyFingerprint, decodeRecoveryCode } from '../lib/crypto';
import type { Couple, Profile } from '../lib/supabase';
import { saveCoupleKey } from '../lib/vault';

interface RecoveryRestoreScreenProps {
  profile: Profile;
  couple: Couple;
  onRestored: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

export function RecoveryRestoreScreen({
  profile,
  couple,
  onRestored,
  onOpenSettings,
  onSignOut,
}: RecoveryRestoreScreenProps) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRestore = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const keyBytes = await decodeRecoveryCode(code);
      const fingerprint = await computeKeyFingerprint(keyBytes);
      if (fingerprint.toUpperCase() !== couple.key_fingerprint.toUpperCase()) {
        throw new Error(
          `That recovery code belongs to a different key (${fingerprint}), expected ${couple.key_fingerprint}.`,
        );
      }
      await saveCoupleKey(couple.id, keyBytes, fingerprint, true);
      onRestored();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore encryption key.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ios-app">
      <header className="ios-topbar">
        <div>
          <h1 className="ios-topbar-title">Unlock Kristance</h1>
          <p className="ios-topbar-sub">Signed in as {profile.display_name}</p>
        </div>
        <div className="top-bar-actions">
          <button type="button" className="icon-btn" onClick={onOpenSettings}>
            Settings
          </button>
          <button type="button" className="icon-btn" onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </header>
      <main className="ios-content centered">

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Enter your recovery code</h2>
            <p className="card-desc">
              This device doesn&apos;t have your private encryption key yet (this happens on a new iPhone or if Safari cleared website data).
            </p>
          </div>
        </div>

        <div>
          <span className="fingerprint-pill">Expected Key ID: {couple.key_fingerprint}</span>
        </div>

        {error && <div className="notice notice-danger">{error}</div>}

        <form className="form-stack" onSubmit={(e) => void handleRestore(e)}>
          <label className="field-label">
            Recovery code
            <textarea
              className="textarea-input"
              placeholder="KRIS-XXXXX-XXXXX-..."
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </label>

          <button type="submit" className="btn btn-primary btn-full" disabled={busy || !code.trim()}>
            {busy ? 'Checking...' : 'Unlock Key'}
          </button>
        </form>

        <p className="helper-text">
          If your partner still has Kristance unlocked on their phone, they can open <strong>You → Recovery Code</strong> and share it privately with you.
        </p>
      </section>
      </main>
    </div>
  );
}
