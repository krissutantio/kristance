import { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Bell,
  Check,
  ChevronRight,
  CloudSun,
  HardDrive,
  KeyRound,
  Palette,
  ShieldAlert,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { clearMemoryMediaCache } from '../lib/clipsApi';
import { isCozySoundEnabled, playCozyChime, setCozySoundEnabled } from '../lib/cozyAudio';
import { encodeRecoveryCode } from '../lib/crypto';
import { formatBytes } from '../lib/media';
import { clearMediaCache, getMediaCacheStats, type MediaCacheStats } from '../lib/mediaCache';
import { clearOfflineCache } from '../lib/offlineCache';
import { isCurrentlyPaused } from '../lib/promptSchedule';
import { formatError, supabase, type Couple, type Profile } from '../lib/supabase';
import {
  APP_THEMES,
  applyAppTheme,
  getSavedTheme,
  getThemeMeta,
  type AppThemeId,
} from '../lib/theme';
import { clearAllVaultKeys, deleteCoupleKey, type StoredCoupleKey } from '../lib/vault';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { PlushieCameo } from './PlushieCameo';
import { PromptSettingsCard } from './PromptSettingsCard';
import { WeatherCityCard } from './WeatherCityCard';

interface SettingsScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple | null;
  storedKey: StoredCoupleKey | null;
  onBack?: () => void;
  onProfileUpdated?: () => void;
  onOpenStats?: () => void;
  onOpenHardwareCheck: () => void;
  onSignOut: (clearLocalKey: boolean) => void;
  onUnpaired: () => void;
  onAccountDeleted: () => void;
}

type SettingsSheetId = null | 'appearance' | 'weather' | 'prompts' | 'recovery' | 'cache' | 'account';

export function SettingsScreen({
  profile,
  partner,
  couple,
  storedKey,
  onBack,
  onProfileUpdated,
  onOpenStats,
  onOpenHardwareCheck,
  onSignOut,
  onUnpaired,
  onAccountDeleted,
}: SettingsScreenProps) {
  const [activeSheet, setActiveSheet] = useState<SettingsSheetId>(null);
  const [selectedTheme, setSelectedTheme] = useState<AppThemeId>(() => getSavedTheme());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isCozySoundEnabled());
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
  }, [activeSheet]);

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
      setActiveSheet(null);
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
      setActiveSheet(null);
      onAccountDeleted();
    } catch (err) {
      setError(formatError(err, 'Could not delete account.'));
    } finally {
      setBusy(false);
    }
  };

  const tempUnit = profile.temp_unit === 'C' ? '°C' : '°F';
  const weatherValue = profile.weather_city
    ? `${profile.weather_city.split(',')[0]} · ${tempUnit}`
    : `Set city · ${tempUnit}`;

  const promptsPaused = isCurrentlyPaused({
    prompts_paused: profile.prompts_paused ?? false,
    prompts_paused_until: profile.prompts_paused_until ?? null,
  });
  const promptValue = promptsPaused
    ? 'Paused'
    : profile.prompt_mode === 'low_key'
      ? 'Low-key'
      : 'Hourly';

  const userInitial = (profile.display_name || 'K').trim().charAt(0).toUpperCase();

  const currentThemeMeta = getThemeMeta(selectedTheme);

  const sheetTitle =
    activeSheet === 'appearance'
      ? 'Appearance & Sound'
      : activeSheet === 'weather'
        ? 'Weather & City'
        : activeSheet === 'prompts'
          ? 'Prompts & Waking Hours'
          : activeSheet === 'recovery'
            ? 'Recovery Code'
            : activeSheet === 'cache'
              ? 'Local Media Cache'
              : 'Privacy & Account';

  const content = (
    <>
      {error && <div className="notice notice-danger">{error}</div>}

      <section className="ios-settings-profile">
        <div className="ios-profile-avatar" aria-hidden="true">
          {userInitial}
        </div>
        <div className="ios-profile-meta" style={{ flex: '1 1 auto' }}>
          <div className="ios-profile-name">{profile.display_name}</div>
          <div className="ios-profile-sub">
            {partner ? `Paired with ${partner.display_name}` : 'Not paired yet'}
            {couple?.paired_at ? ` · since ${new Date(couple.paired_at).toLocaleDateString()}` : ''}
          </div>
          <div className="ios-profile-tags">
            <span className="ios-mini-pill">{profile.timezone}</span>
          </div>
        </div>
        {couple?.status === 'paired' && (
          <PlushieCameo
            coupleId={couple.id}
            context="profile"
            partnerName={partner?.display_name}
            size={46}
            compact
          />
        )}
      </section>

      {couple?.status === 'paired' && onOpenStats && (
        <div className="ios-group">
          <div className="ios-group-label">Us</div>
          <div className="ios-group-list">
            <button type="button" className="ios-group-row" onClick={onOpenStats}>
              <span className="ios-group-icon amber" aria-hidden="true">
                <Trophy size={18} strokeWidth={2} />
              </span>
              <span className="ios-group-main">Couple Stats &amp; Streak</span>
              <span className="ios-group-val">Cozy Cup</span>
              <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="ios-group">
        <div className="ios-group-label">Preferences</div>
        <div className="ios-group-list">
          <button
            type="button"
            className="ios-group-row"
            onClick={() => setActiveSheet('appearance')}
          >
            <span className="ios-group-icon" aria-hidden="true">
              <Palette size={18} strokeWidth={2} />
            </span>
            <span className="ios-group-main">Appearance &amp; Sound</span>
            <span className="ios-group-val">{currentThemeMeta.name}</span>
            <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
          </button>

          {couple?.status === 'paired' && onProfileUpdated && (
            <>
              <button
                type="button"
                className="ios-group-row"
                onClick={() => setActiveSheet('weather')}
              >
                <span className="ios-group-icon amber" aria-hidden="true">
                  <CloudSun size={18} strokeWidth={2} />
                </span>
                <span className="ios-group-main">Weather &amp; City</span>
                <span className="ios-group-val">{weatherValue}</span>
                <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
              </button>

              <button
                type="button"
                className="ios-group-row"
                onClick={() => setActiveSheet('prompts')}
              >
                <span className="ios-group-icon" aria-hidden="true">
                  <Bell size={18} strokeWidth={2} />
                </span>
                <span className="ios-group-main">Prompts &amp; Waking Hours</span>
                <span className="ios-group-val">{promptValue}</span>
                <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="ios-group">
        <div className="ios-group-label">Privacy &amp; Storage</div>
        <div className="ios-group-list">
          {storedKey && recoveryCode && (
            <button
              type="button"
              className="ios-group-row"
              onClick={() => setActiveSheet('recovery')}
            >
              <span className="ios-group-icon sage" aria-hidden="true">
                <KeyRound size={18} strokeWidth={2} />
              </span>
              <span className="ios-group-main">Recovery Code</span>
              <span className="ios-group-val">
                {storedKey.recoverySaved ? 'Saved' : 'Tap to view'}
              </span>
              <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="ios-group-row"
            onClick={() => {
              setCacheClearedMsg(null);
              setActiveSheet('cache');
            }}
          >
            <span className="ios-group-icon sky" aria-hidden="true">
              <HardDrive size={18} strokeWidth={2} />
            </span>
            <span className="ios-group-main">Local Media Cache</span>
            <span className="ios-group-val">
              {cacheStats.count} · {formatBytes(cacheStats.totalBytes)}
            </span>
            <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
          </button>

          <button
            type="button"
            className="ios-group-row"
            onClick={onOpenHardwareCheck}
          >
            <span className="ios-group-icon oat" aria-hidden="true">
              <Smartphone size={18} strokeWidth={2} />
            </span>
            <span className="ios-group-main">Device Check</span>
            <span className="ios-group-val">Camera &amp; Push</span>
            <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="ios-group">
        <div className="ios-group-label">Account</div>
        <div className="ios-group-list">
          <button
            type="button"
            className="ios-group-row"
            onClick={() => {
              setError(null);
              setConfirmUnpair(false);
              setShowDeleteBox(false);
              setDeleteConfirmText('');
              setActiveSheet('account');
            }}
          >
            <span className="ios-group-icon danger" aria-hidden="true">
              <ShieldAlert size={18} strokeWidth={2} />
            </span>
            <span className="ios-group-main">Privacy &amp; Account</span>
            <span className="ios-group-val">Sign out &amp; more</span>
            <ChevronRight size={17} strokeWidth={2} className="ios-group-chev" aria-hidden="true" />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {activeSheet && (
          <IosSheet
            ariaLabel={sheetTitle}
            onClose={() => setActiveSheet(null)}
            header={
              <ModalHeader
                title={sheetTitle}
                leftLabel="Done"
                leftIcon="close"
                onLeftClick={() => setActiveSheet(null)}
              />
            }
          >
          {activeSheet === 'appearance' && (
            <>
              <section className="card">
                <div>
                  <h2 className="card-title">Color Theme</h2>
                  <p className="card-desc">
                    Updates this iPhone&apos;s palette, dark mode, 2D map, and 3D globe instantly.
                  </p>
                </div>
                <div className="theme-picker-grid">
                  {APP_THEMES.map((theme) => {
                    const active = selectedTheme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        className={`theme-card ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        onClick={() => {
                          setSelectedTheme(theme.id);
                          applyAppTheme(theme.id);
                          playCozyChime();
                        }}
                      >
                        <div className="theme-card-top">
                          <span className="theme-dots" aria-hidden="true">
                            {theme.swatches.map((hex) => (
                              <span
                                key={hex}
                                className="theme-dot"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                          {active && (
                            <span className="theme-check" aria-hidden="true">
                              <Check size={13} strokeWidth={2.8} />
                            </span>
                          )}
                        </div>
                        <span className="theme-card-name">{theme.name}</span>
                        <span className="theme-card-sub">{theme.tagline}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="card">
                <div className="toggle-row" style={{ padding: 0, border: 'none' }}>
                  <div className="inline-icon" style={{ gap: 10 }}>
                    <span className="ios-group-icon sage" aria-hidden="true">
                      {soundEnabled ? (
                        <Volume2 size={18} strokeWidth={2} />
                      ) : (
                        <VolumeX size={18} strokeWidth={2} />
                      )}
                    </span>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700 }}>Cozy Sound Effects</div>
                      <div className="helper-text">
                        Soft taps, plushie pops &amp; reveal chimes
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soundEnabled}
                    aria-label="Toggle cozy sound effects"
                    className="ios-switch"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      setCozySoundEnabled(next);
                      if (next) playCozyChime();
                    }}
                  >
                    <span className="ios-switch-thumb" />
                  </button>
                </div>
              </section>
            </>
          )}

          {activeSheet === 'weather' && onProfileUpdated && (
            <WeatherCityCard profile={profile} onUpdated={onProfileUpdated} />
          )}

          {activeSheet === 'prompts' && onProfileUpdated && (
            <PromptSettingsCard profile={profile} onUpdated={onProfileUpdated} />
          )}

          {activeSheet === 'recovery' && storedKey && recoveryCode && (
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
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={() => setRevealCode(true)}
                >
                  Reveal Recovery Code
                </button>
              )}
            </section>
          )}

          {activeSheet === 'cache' && (
            <section className="card">
              <h2 className="card-title">Local Media Cache</h2>
              <p className="card-desc">
                Watched clips stay cached encrypted on this iPhone so replaying moments stays instant and works offline.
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
          )}

          {activeSheet === 'account' && (
            <section className="card">
              {error && <div className="notice notice-danger">{error}</div>}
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
                onClick={() => {
                  setActiveSheet(null);
                  onSignOut(clearKeyOnSignOut);
                }}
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
                  style={{ color: 'var(--danger)', borderColor: 'var(--danger-border)' }}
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
          )}
          </IosSheet>
        )}
      </AnimatePresence>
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
