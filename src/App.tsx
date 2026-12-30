import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Trophy, Heart } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { BottomTabBar, type AppTab } from './components/BottomTabBar';
import { HardwareCheckScreen } from './components/HardwareCheckScreen';
import { MemoriesScreen, type MemoriesSubTab } from './components/MemoriesScreen';
import { PairingScreen } from './components/PairingScreen';
import { PetsScreen } from './components/PetsScreen';
import { Portal } from './components/Portal';
import { RecoveryRestoreScreen } from './components/RecoveryRestoreScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { SetupMissingCard } from './components/SetupMissingCard';
import { StatsSheetModal } from './components/StatsSheetModal';
import { TodayScreen } from './components/TodayScreen';
import { VisitScreen } from './components/VisitScreen';
import { clearMemoryMediaCache, warmMediaCache } from './lib/clipsApi';
import { importAesKey } from './lib/crypto';
import { clearOfflineCache, writeOfflineCache } from './lib/offlineCache';
import { ensurePetState } from './lib/petApi';
import { syncCurrentPushSubscription } from './lib/pushApi';
import { registerServiceWorker } from './lib/pwa';
import {
  formatError,
  isSupabaseConfigured,
  supabase,
  type Couple,
  type OotdPostRow,
  type OotdReactionRow,
  type Profile,
} from './lib/supabase';
import { NUDGE_META } from './lib/presence';
import { getTimeOfDayAtmosphere, type TimeOfDayAtmosphere } from './lib/theme';
import { useCouplePresence } from './lib/useCouplePresence';
import { useLiveDeviceTimezone } from './lib/useLiveTodayDate';
import { clearAllVaultKeys, loadCoupleKey, type StoredCoupleKey } from './lib/vault';

function readIncomingPairHash(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.startsWith('#pair=')) return null;
  const payload = hash.slice('#pair='.length).split('&')[0].trim();
  return payload || null;
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [storedKey, setStoredKey] = useState<StoredCoupleKey | null>(null);
  const [aesKey, setAesKey] = useState<CryptoKey | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  const [incomingPairCode, setIncomingPairCode] = useState<string | null>(() => readIncomingPairHash());
  const [showHardwareCheck, setShowHardwareCheck] = useState(false);
  const [showRecoverySettings, setShowRecoverySettings] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [memoriesInitialTab, setMemoriesInitialTab] = useState<MemoriesSubTab>('map');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [todAtmosphere, setTodAtmosphere] = useState<TimeOfDayAtmosphere>(() =>
    getTimeOfDayAtmosphere(new Date().getHours()),
  );
  const liveDeviceTz = useLiveDeviceTimezone();

  useEffect(() => {
    const syncTod = () => setTodAtmosphere(getTimeOfDayAtmosphere(new Date().getHours()));
    const interval = window.setInterval(syncTod, 300_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncTod();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  const lastSyncedTzRef = useRef<string | null>(null);
  const [nudgeSentFlash, setNudgeSentFlash] = useState(false);

  const {
    partnerOnline,
    partnerTab,
    incomingNudge,
    sendLiveNudge,
    dismissIncomingNudge,
  } = useCouplePresence({
    coupleId: couple?.id ?? null,
    myUserId: profile?.id ?? null,
    partnerId: partner?.id ?? null,
    activeTab,
    enabled: Boolean(session && couple?.status === 'paired' && profile && partner),
  });

  const handleQuickNudge = useCallback(
    (kind: Parameters<typeof sendLiveNudge>[0] = 'heart_wave') => {
      sendLiveNudge(kind);
      setNudgeSentFlash(true);
      window.setTimeout(() => setNudgeSentFlash(false), 1600);
    },
    [sendLiveNudge],
  );

  // Immediately keep profile.timezone synced to the phone's live IANA timezone anywhere on Earth
  useEffect(() => {
    if (!supabase || !profile?.id || !liveDeviceTz) return;
    if (profile.timezone === liveDeviceTz) {
      lastSyncedTzRef.current = liveDeviceTz;
      return;
    }
    if (lastSyncedTzRef.current === `${profile.id}:${liveDeviceTz}`) return;
    lastSyncedTzRef.current = `${profile.id}:${liveDeviceTz}`;
    setProfile((curr) => (curr && curr.id === profile.id ? { ...curr, timezone: liveDeviceTz } : curr));
    void supabase
      .from('profiles')
      .update({ timezone: liveDeviceTz })
      .eq('id', profile.id)
      .then(() => {});
  }, [profile?.id, profile?.timezone, liveDeviceTz]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    void registerServiceWorker().catch(() => {});
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const clearIncomingPairCode = useCallback(() => {
    setIncomingPairCode(null);
    if (window.location.hash.startsWith('#pair=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const loadAccountState = useCallback(async (activeSession: Session) => {
    if (!supabase) return;
    const userId = activeSession.user.id;
    setDataLoading(true);
    setAccountError(null);
    try {
      let { data: profData, error: selectErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (selectErr) throw selectErr;

      // Single source of truth for creating the profile row after sign-up
      if (!profData) {
        const userMeta = activeSession.user.user_metadata;
        const fallbackName =
          typeof userMeta?.display_name === 'string' && userMeta.display_name.trim()
            ? userMeta.display_name.trim()
            : 'Partner';
        const fallbackTz =
          typeof userMeta?.timezone === 'string' && userMeta.timezone.trim()
            ? userMeta.timezone.trim()
            : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const { data: created, error: upsertErr } = await supabase
          .from('profiles')
          .upsert(
            { id: userId, display_name: fallbackName, timezone: fallbackTz },
            { onConflict: 'id' },
          )
          .select()
          .single();
        if (upsertErr) throw upsertErr;
        profData = created;
      }

      let myProfile = profData as Profile | null;
      const deviceTz =
        typeof Intl !== 'undefined'
          ? Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || null
          : null;
      if (myProfile && deviceTz && myProfile.timezone !== deviceTz) {
        myProfile = { ...myProfile, timezone: deviceTz };
        void supabase
          .from('profiles')
          .update({ timezone: deviceTz })
          .eq('id', userId)
          .then(() => {});
      }
      setProfile(myProfile);

      if (!myProfile?.couple_id) {
        setCouple(null);
        setPartner(null);
        setStoredKey(null);
        setAesKey(null);
        return;
      }

      const { data: coupleData, error: coupleErr } = await supabase
        .from('couples')
        .select('*')
        .eq('id', myProfile.couple_id)
        .maybeSingle();
      if (coupleErr) throw coupleErr;

      const myCouple = coupleData as Couple | null;
      setCouple(myCouple);

      if (!myCouple) {
        setPartner(null);
        setStoredKey(null);
        setAesKey(null);
        return;
      }

      const partnerId =
        myCouple.partner_a_id === userId ? myCouple.partner_b_id : myCouple.partner_a_id;
      if (partnerId) {
        const { data: partnerData } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', partnerId)
          .maybeSingle();
        setPartner((partnerData as Profile | null) ?? null);
      } else {
        setPartner(null);
      }

      if (myCouple.status === 'paired') {
        const local = await loadCoupleKey(myCouple.id);
        if (local) {
          const imported = await importAesKey(local.keyBytes);
          setStoredKey(local);
          setAesKey(imported);
          void syncCurrentPushSubscription(userId);
        } else {
          setStoredKey(null);
          setAesKey(null);
        }
      } else {
        setStoredKey(null);
        setAesKey(null);
      }
    } catch (err) {
      setAccountError(formatError(err, 'Could not load your profile.'));
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user?.id) {
      void loadAccountState(session);
    } else {
      setProfile(null);
      setPartner(null);
      setCouple(null);
      setStoredKey(null);
      setAesKey(null);
      setAccountError(null);
      setShowRecoverySettings(false);
      setSettingsOpen(false);
      setActiveTab('today');
    }
  }, [session, loadAccountState]);

  // Live sync for couple & profile updates (visit date, cozy status, weather city)
  useEffect(() => {
    if (!supabase || !couple?.id || couple.status !== 'paired') return;
    const coupleId = couple.id;
    let lastResumeMs = 0;

    const refreshProfilesOnResume = async () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (now - lastResumeMs < 3000) return;
      lastResumeMs = now;
      try {
        const { data } = await supabase!
          .from('profiles')
          .select('*')
          .eq('couple_id', coupleId);
        if (!data) return;
        const deviceTz =
          typeof Intl !== 'undefined'
            ? Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || null
            : null;
        for (const row of data as Profile[]) {
          if (row.id === profile?.id && deviceTz && row.timezone !== deviceTz) {
            const synced = { ...row, timezone: deviceTz };
            setProfile((curr) => (curr && curr.id === row.id ? synced : curr));
            void supabase!
              .from('profiles')
              .update({ timezone: deviceTz })
              .eq('id', row.id)
              .then(() => {});
          } else {
            setProfile((curr) => (curr && curr.id === row.id ? row : curr));
          }
          setPartner((curr) => (curr && curr.id === row.id ? row : curr));
        }
      } catch {
        // Best-effort resume sync
      }
    };

    const onResume = () => {
      void refreshProfilesOnResume();
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('online', onResume);

    const channel = supabase
      .channel(`couple-sync-${coupleId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'couples', filter: `id=eq.${coupleId}` },
        (payload) => {
          setCouple(payload.new as Couple);
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `couple_id=eq.${coupleId}` },
        (payload) => {
          const updated = payload.new as Profile;
          setProfile((curr) => (curr && curr.id === updated.id ? updated : curr));
          setPartner((curr) => (curr && curr.id === updated.id ? updated : curr));
        },
      )
      .subscribe();
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('online', onResume);
      void supabase?.removeChannel(channel);
    };
  }, [couple?.id, couple?.status]);

  // Background offline warm-up for OOTDs (especially favorites) and Pets once per paired session
  useEffect(() => {
    if (!supabase || !couple?.id || couple.status !== 'paired' || !aesKey || !isOnline) return;
    let active = true;
    const coupleId = couple.id;

    const warmOfflineData = async () => {
      try {
        const [{ data: postData }, { data: reactData }] = await Promise.all([
          supabase!
            .from('ootd_posts')
            .select('*')
            .eq('couple_id', coupleId)
            .order('local_date', { ascending: false }),
          supabase!
            .from('ootd_reactions')
            .select('*')
            .eq('couple_id', coupleId)
            .order('created_at', { ascending: true }),
        ]);

        if (!active) return;
        const allPosts = (postData ?? []) as OotdPostRow[];
        const rawReactions = (reactData ?? []) as OotdReactionRow[];
        writeOfflineCache(`ootd:${coupleId}`, { posts: allPosts, reactions: rawReactions });

        const favPaths = allPosts.filter((p) => p.is_favorite).map((p) => p.storage_path);
        const recentPaths = allPosts.slice(0, 4).map((p) => p.storage_path);
        void warmMediaCache([...favPaths, ...recentPaths]);
      } catch {
        // Best-effort offline warming
      }

      try {
        const pet = await ensurePetState(coupleId);
        if (active) {
          writeOfflineCache(`pet_state:${coupleId}`, pet);
        }
      } catch {
        // Best-effort offline warming
      }
    };

    void warmOfflineData();
    return () => {
      active = false;
    };
  }, [couple?.id, couple?.status, aesKey, isOnline]);

  const handleSignOut = async (clearLocalKey = false) => {
    if (clearLocalKey) {
      await clearAllVaultKeys();
      clearMemoryMediaCache();
      clearOfflineCache();
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setShowRecoverySettings(false);
    setSettingsOpen(false);
    setActiveTab('today');
  };

  if (showHardwareCheck) {
    return <HardwareCheckScreen onBack={() => setShowHardwareCheck(false)} />;
  }

  if (!isSupabaseConfigured) {
    return <SetupMissingCard onOpenHardwareCheck={() => setShowHardwareCheck(true)} />;
  }

  if (!authReady || (session && dataLoading && !profile)) {
    return (
      <div className="ios-app">
        <main className="ios-content centered">
          <div className="loading-screen">
            <h1 className="app-title" style={{ marginBottom: 4 }}>Kristance</h1>
            <span>Opening your private space...</span>
          </div>
        </main>
      </div>
    );
  }

  if (!session) {
    return (
      <AuthScreen
        incomingPairCode={incomingPairCode}
        onOpenHardwareCheck={() => setShowHardwareCheck(true)}
        onAuthenticated={() => {
          // onAuthStateChange updates session & loads profile
        }}
      />
    );
  }

  if (!profile) {
    if (dataLoading && !accountError) {
      return (
        <div className="ios-app">
          <main className="ios-content centered">
            <div className="loading-screen">
              <span>Loading your profile...</span>
            </div>
          </main>
        </div>
      );
    }

    const errorText = accountError ?? 'Your profile could not be loaded right now.';
    const looksLikeMissingMigration = /profiles|schema cache|does not exist/i.test(errorText);

    return (
      <div className="ios-app">
        <header className="ios-topbar">
          <div>
            <h1 className="ios-topbar-title">Kristance</h1>
            <p className="ios-topbar-sub">Account setup check</p>
          </div>
          <button type="button" className="icon-btn" onClick={() => void handleSignOut(false)}>
            Sign Out
          </button>
        </header>
        <main className="ios-content centered">
          <section className="card">
            <h2 className="card-title">Couldn&apos;t load your profile</h2>
            <div className="notice notice-danger">{errorText}</div>
            {looksLikeMissingMigration && (
              <p className="helper-text">
                Make sure you ran <code>supabase/migrations/001_step1_auth_pairing.sql</code> in Supabase SQL Editor.
              </p>
            )}
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void loadAccountState(session)}
              >
                Try Again
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleSignOut(false)}
              >
                Sign Out
              </button>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (!couple || couple.status !== 'paired') {
    return (
      <PairingScreen
        profile={profile}
        couple={couple}
        incomingPairCode={incomingPairCode}
        onClearIncomingPairCode={clearIncomingPairCode}
        onPaired={() => void loadAccountState(session)}
        onSignOut={() => void handleSignOut(false)}
      />
    );
  }

  if (!storedKey || !aesKey) {
    if (showRecoverySettings) {
      return (
        <SettingsScreen
          profile={profile}
          partner={partner}
          couple={couple}
          storedKey={null}
          onBack={() => setShowRecoverySettings(false)}
          onOpenHardwareCheck={() => setShowHardwareCheck(true)}
          onSignOut={(clearLocalKey) => void handleSignOut(clearLocalKey)}
          onUnpaired={() => {
            setShowRecoverySettings(false);
            void loadAccountState(session);
          }}
          onAccountDeleted={() => {
            setShowRecoverySettings(false);
            setSession(null);
          }}
        />
      );
    }

    return (
      <RecoveryRestoreScreen
        profile={profile}
        couple={couple}
        onRestored={() => void loadAccountState(session)}
        onOpenSettings={() => setShowRecoverySettings(true)}
        onSignOut={() => void handleSignOut(false)}
      />
    );
  }

  const coupleTitle = partner
    ? `${profile.display_name} & ${partner.display_name}`
    : profile.display_name;

  const topBarMeta: Record<AppTab, string> = {
    today: coupleTitle,
    pets: 'Plushies',
    together: 'Together',
    memories: 'Memories',
  };

  const userInitial = (profile.display_name || 'U').trim().charAt(0).toUpperCase();

  return (
    <MotionConfig reducedMotion="user">
      <div className="ios-app" data-tod={todAtmosphere}>
        <header className="ios-topbar slim">
          <div className="topbar-title-group">
            <h1 className="ios-topbar-title">{topBarMeta[activeTab]}</h1>
            {partnerOnline && partner && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                className="topbar-presence-pill"
                aria-label={`${partner.display_name} is here now — tap to send a heart wave`}
                onClick={() => handleQuickNudge('heart_wave')}
              >
                <span className="live-breathe-dot" aria-hidden="true" />
                <span>{nudgeSentFlash ? 'Sent ♥' : `${partner.display_name} here`}</span>
              </motion.button>
            )}
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="topbar-stats-btn"
              aria-label="Open couple stats and streak"
              onClick={() => setStatsOpen(true)}
            >
              <Trophy size={15} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="topbar-avatar-btn"
              aria-label="Open profile and settings"
              onClick={() => setSettingsOpen(true)}
            >
              {userInitial}
            </button>
          </div>
        </header>

        <main className="ios-content">
          {!isOnline && (
            <div className="offline-bar" role="status">
              Offline — cached clips &amp; photos still play
            </div>
          )}

          {/* Keep Today mounted so Realtime subscriptions, decrypted clips & hour selection never reset */}
          <motion.div
            initial={false}
            animate={
              activeTab === 'today'
                ? { opacity: 1, y: 0 }
                : { opacity: 0, y: 6 }
            }
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{
              display: activeTab === 'today' ? 'flex' : 'none',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <TodayScreen
              profile={profile}
              partner={partner}
              couple={couple}
              storedKey={storedKey}
              aesKey={aesKey}
              isActiveTab={activeTab === 'today' && !settingsOpen && !statsOpen}
              partnerOnline={partnerOnline}
              partnerTab={partnerTab}
              onQuickNudge={handleQuickNudge}
              onOpenTogether={() => setActiveTab('together')}
              onRecoverySaved={() => void loadAccountState(session)}
              onProfileUpdated={() => void loadAccountState(session)}
              onOpenMemories={(sub) => {
                setMemoriesInitialTab(sub);
                setActiveTab('memories');
              }}
            />
          </motion.div>

          {activeTab !== 'today' && (
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              {activeTab === 'pets' && (
                <PetsScreen couple={couple} profile={profile} partner={partner} aesKey={aesKey} />
              )}

              {activeTab === 'together' && (
                <VisitScreen
                  profile={profile}
                  partner={partner}
                  couple={couple}
                  aesKey={aesKey}
                  onCoupleUpdated={(updated) => setCouple(updated)}
                />
              )}

              {activeTab === 'memories' && (
                <MemoriesScreen
                  profile={profile}
                  partner={partner}
                  couple={couple}
                  aesKey={aesKey}
                  initialTab={memoriesInitialTab}
                  onTabChange={setMemoriesInitialTab}
                />
              )}
            </motion.div>
          )}
        </main>

        <BottomTabBar
          activeTab={activeTab}
          onChange={setActiveTab}
          activityDots={
            partnerOnline && partnerTab && partnerTab !== activeTab
              ? { [partnerTab]: 'live' }
              : undefined
          }
        />

        <Portal>
          <AnimatePresence>
            {incomingNudge && partner && (
              <div className="live-nudge-toast-wrap" role="status" aria-live="polite">
                <motion.button
                  key={incomingNudge.id}
                  type="button"
                  className="live-nudge-banner"
                  initial={{ opacity: 0, y: -22, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -16, scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  onClick={dismissIncomingNudge}
                >
                  <Heart size={15} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                  <span>
                    {partner.display_name} {NUDGE_META[incomingNudge.kind].phrase}
                  </span>
                </motion.button>
              </div>
            )}
          </AnimatePresence>
        </Portal>

        <AnimatePresence>
          {statsOpen && (
            <StatsSheetModal
              couple={couple}
              profile={profile}
              partner={partner}
              onClose={() => setStatsOpen(false)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {settingsOpen && (
            <motion.div
              className="settings-overlay"
              role="dialog"
              aria-modal="true"
              aria-label="Profile and settings"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 390, damping: 38, mass: 0.88 }}
            >
              <SettingsScreen
                profile={profile}
                partner={partner}
                couple={couple}
                storedKey={storedKey}
                onBack={() => setSettingsOpen(false)}
                onProfileUpdated={() => void loadAccountState(session)}
                onOpenHardwareCheck={() => {
                  setSettingsOpen(false);
                  setShowHardwareCheck(true);
                }}
                onSignOut={(clearLocalKey) => void handleSignOut(clearLocalKey)}
                onUnpaired={() => {
                  setSettingsOpen(false);
                  setActiveTab('today');
                  void loadAccountState(session);
                }}
                onAccountDeleted={() => {
                  setSettingsOpen(false);
                  setActiveTab('today');
                  setSession(null);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export default App;
