import { useEffect, useState } from 'react';
import { clearMemoryMediaCache } from '../lib/clipsApi';
import { encodeRecoveryCode } from '../lib/crypto';
import { formatBytes } from '../lib/media';
import { clearMediaCache, getMediaCacheStats, type MediaCacheStats } from '../lib/mediaCache';
import { clearOfflineCache } from '../lib/offlineCache';
import { formatError, supabase, type Couple, type Profile } from '../lib/supabase';
import { clearAllVaultKeys, deleteCoupleKey, type StoredCoupleKey } from '../lib/vault';
import { ModalHeader } from './ModalHeader';
import { PromptSettingsCard } from './PromptSettingsCard';
import { WeatherCityCard } from './WeatherCityCard';

interface SettingsScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple | null;
  storedKey: StoredCoupleKey | null;
  onBack?: () => void;
  onProfileUpdated?: () => void;
  onOpenHardwareCheck: () => void;
  onSignOut: (clearLocalKey: boolean) => void;
  onUnpaired: () => void;
  onAccountDeleted: () => void;
}

export function SettingsScreen({
  profile,
  partner,
  couple,
  storedKey,
  onBack,
  onProfileUpdated,
  onOpenHardwareCheck,
  onSignOut,
  onUnpaired,
  onAccountDeleted,
}: SettingsScreenProps) {
  const [revealCode, setRevealCode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [clearKeyOnSignOut, setClearKeyOnSignOut] = useState(false);

  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [showDeleteBox, setShowDeleteBox] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cacheStats, setCacheStats] = useState<MediaCacheStats>({ count: 0, totalBytes: 0 });
  const [cacheClearedMsg, setCacheClearedMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getMediaCacheStats().then((stats) => {
      if (active) setCacheStats(stats);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (storedKey) {
      encodeRecoveryCode(storedKey.keyBytes)
        .then((code) => {
          if (active) setRecoveryCode(code);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [storedKey]);

  const handleCopy = async () => {
    if (!recoveryCode) return;
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy your recovery code:', recoveryCode);
    }
  };

  const handleUnpair = async () => {
    if (!supabase || !couple) return;
    setError(null);
    setBusy(true);
    try {
      const { error: rpcErr } = await supabase.rpc('unpair_couple');
      if (rpcErr) throw rpcErr;
      await deleteCoupleKey(couple.id);
      clearMemoryMediaCache();
      await clearMediaCache();
      clearOfflineCache();
      onUnpaired();
    } catch (err) {
      setError(formatError(err, 'Could not unpair.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!supabase || deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setError(null);
    setBusy(true);
    try {
      const { error: rpcErr } = await supabase.rpc('delete_my_account');
      if (rpcErr) throw rpcErr;
      await clearAllVaultKeys();
      clearMemoryMediaCache();
      await clearMediaCache();
      clearOfflineCache();
      await supabase.auth.signOut();
      onAccountDeleted();
    } catch (err) {
      setError(formatError(err, 'Could not delete account.'));
    } finally {
      setBusy(false);
    }
  };

  const content = (
    <>
      {error && <div className="notice notice-danger">{error}</div>}

      <section className="card">
        <h2 className="card-title">Profile &amp; Pair</h2>
        <ul className="diag-list">
          <li className="diag-row">
            <span className="diag-key">You</span>
            <span className="diag-val">{profile.display_name}</span>
          </li>
          <li className="diag-row">
            <span className="diag-key">Your time zone</span>
            <span className="diag-val">{profile.timezone}</span>
          </li>
          <li className="diag-row">
            <span className="diag-key">Partner</span>
            <span className="diag-val">{partner ? partner.display_name : 'Not paired yet'}</span>
          </li>
          {couple?.paired_at && (
            <li className="diag-row">
              <span className="diag-key">Paired on</span>
              <span className="diag-val">{new Date(couple.paired_at).toLocaleDateString()}</span>
            </li>
          )}
          {couple && (
            <li className="diag-row">
              <span className="diag-key">Key ID</span>
              <span className="diag-val">{couple.key_fingerprint}</span>
            </li>
          )}
        </ul>
      </section>

      {couple?.status === 'paired' && onProfileUpdated && (
        <>
          <WeatherCityCard profile={profile} onUpdated={onProfileUpdated} />
          <PromptSettingsCard profile={profile} onUpdated={onProfileUpdated} />
        </>
      )}

      {storedKey && recoveryCode && (
        <section className="card">
          <h2 className="card-title">Recovery Code</h2>
          <p className="card-desc">
            iOS may clear local web app storage if an app goes unused for a long time or your iPhone is full. Keep a copy of this code in Apple Passwords.
          </p>

          {revealCode ? (
            <>
              <div className="mono-box">{recoveryCode}</div>
              <div className="btn-row">
                <button type="button" className="btn btn-primary" onClick={() => void handleCopy()}>
                  {copied ? 'Copied!' : 'Copy Code'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setRevealCode(false)}>
                  Hide
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn btn-secondary btn-full" onClick={() => setRevealCode(true)}>
              Reveal Recovery Code
            </button>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="card-title">Local Media Cache</h2>
        <p className="card-desc">
          Watched clips stay cached encrypted on this iPhone so replays don&apos;t use up Supabase&apos;s free monthly bandwidth.
        </p>
        <div className="diag-row" style={{ borderBottom: 'none', paddingTop: 0 }}>
          <span className="diag-key">Cached items</span>
          <span className="diag-val">
            {cacheStats.count} ({formatBytes(cacheStats.totalBytes)})
          </span>
        </div>
        {cacheClearedMsg && <div className="notice notice-sage">{cacheClearedMsg}</div>}
        <button
          type="button"
          className="btn btn-secondary btn-full"
          disabled={cacheStats.count === 0}
          onClick={() => {
            void clearMediaCache().then(() => {
              clearMemoryMediaCache();
              setCacheStats({ count: 0, totalBytes: 0 });
              setCacheClearedMsg('Cleared cached clips from this iPhone.');
            });
          }}
        >
          Clear Cached Clips
        </button>
      </section>

      <section className="card">
        <h2 className="card-title">Camera &amp; Notification Check</h2>
        <p className="card-desc">
          Re-run the iPhone camera, microphone, and notification test anytime.
        </p>
        <button type="button" className="btn btn-secondary btn-full" onClick={onOpenHardwareCheck}>
          Open Device Check
        </button>
      </section>

      <section className="card">
        <h2 className="card-title">Privacy &amp; Account Controls</h2>

        <label className="toggle-row" style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
          <span>Also clear local encryption key when signing out</span>
          <button
            type="button"
            role="switch"
            aria-checked={clearKeyOnSignOut}
            className="ios-switch"
            onClick={() => setClearKeyOnSignOut((v) => !v)}
          >
            <span className="ios-switch-thumb" aria-hidden="true" />
          </button>
        </label>

        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={() => onSignOut(clearKeyOnSignOut)}
        >
          Sign Out
        </button>

        {couple && (
          <>
            {!confirmUnpair ? (
              <button
                type="button"
                className="btn btn-secondary btn-full"
                style={{ color: 'var(--danger)' }}
                onClick={() => setConfirmUnpair(true)}
              >
                Unpair Accounts
              </button>
            ) : (
              <div className="notice notice-danger" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span>
                  Unpairing disconnects both accounts and removes your shared welcome notes from the server.
                </span>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy}
                    onClick={() => void handleUnpair()}
                  >
                    {busy ? 'Unpairing...' : 'Confirm Unpair'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setConfirmUnpair(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {!showDeleteBox ? (
          <button
            type="button"
            className="btn btn-secondary btn-full"
            style={{ color: 'var(--danger)', borderColor: '#edc6c4' }}
            onClick={() => setShowDeleteBox(true)}
          >
            Delete My Account
          </button>
        ) : (
          <div className="notice notice-danger" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span>
              This permanently deletes your account, unpairs both phones, and wipes all encrypted data on the server. Type <strong>DELETE</strong> to confirm:
            </span>
            <input
              type="text"
              className="text-input-plain"
              placeholder="Type DELETE"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={() => void handleDeleteAccount()}
              >
                {busy ? 'Deleting...' : 'Delete Permanently'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowDeleteBox(false);
                  setDeleteConfirmText('');
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );

  if (onBack) {
    return (
      <div className="ios-app">
        <div className="sheet-drag-handle">
          <div style={{ paddingTop: 'env(safe-area-inset-top)' }} />
          <ModalHeader
            title="Settings"
            subtitle="Privacy, keys & account"
            leftLabel="Back"
            leftIcon="back"
            onLeftClick={onBack}
          />
        </div>
        <main className="ios-content">{content}</main>
      </div>
    );
  }

  return content;
}
