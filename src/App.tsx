import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AuthScreen } from './components/AuthScreen';
import { HardwareCheckScreen } from './components/HardwareCheckScreen';
import { HomeScreen } from './components/HomeScreen';
import { PairingScreen } from './components/PairingScreen';
import { RecoveryRestoreScreen } from './components/RecoveryRestoreScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { SetupMissingCard } from './components/SetupMissingCard';
import { importAesKey } from './lib/crypto';
import { registerServiceWorker } from './lib/pwa';
import { isSupabaseConfigured, supabase, type Couple, type Profile } from './lib/supabase';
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

  const [incomingPairCode, setIncomingPairCode] = useState<string | null>(() => readIncomingPairHash());
  const [showHardwareCheck, setShowHardwareCheck] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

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

  const loadAccountState = useCallback(async (userId: string) => {
    if (!supabase) return;
    setDataLoading(true);
    try {
      let { data: profData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      // Ensure profile exists even if sign-up upsert was interrupted
      if (!profData) {
        const userMeta = (await supabase.auth.getUser()).data.user?.user_metadata;
        const fallbackName =
          typeof userMeta?.display_name === 'string' && userMeta.display_name.trim()
            ? userMeta.display_name.trim()
            : 'Partner';
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const { data: created } = await supabase
          .from('profiles')
          .upsert({ id: userId, display_name: fallbackName, timezone: tz })
          .select()
          .single();
        profData = created;
      }

      const myProfile = profData as Profile | null;
      setProfile(myProfile);

      if (!myProfile?.couple_id) {
        setCouple(null);
        setPartner(null);
        setStoredKey(null);
        setAesKey(null);
        return;
      }

      const { data: coupleData } = await supabase
        .from('couples')
        .select('*')
        .eq('id', myProfile.couple_id)
        .maybeSingle();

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
        } else {
          setStoredKey(null);
          setAesKey(null);
        }
      } else {
        setStoredKey(null);
        setAesKey(null);
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session?.user?.id) {
      void loadAccountState(session.user.id);
    } else {
      setProfile(null);
      setPartner(null);
      setCouple(null);
      setStoredKey(null);
      setAesKey(null);
      setShowSettings(false);
    }
  }, [session?.user?.id, loadAccountState]);

  const handleSignOut = async (clearLocalKey = false) => {
    if (clearLocalKey) {
      await clearAllVaultKeys();
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setShowSettings(false);
  };

  if (showHardwareCheck) {
    return <HardwareCheckScreen onBack={() => setShowHardwareCheck(false)} />;
  }

  if (!isSupabaseConfigured) {
    return <SetupMissingCard onOpenHardwareCheck={() => setShowHardwareCheck(true)} />;
  }

  if (!authReady || (session && dataLoading && !profile)) {
    return (
      <main className="app-shell">
        <div className="loading-screen">
          <h1 className="app-title" style={{ marginBottom: 4 }}>Kristance</h1>
          <span>Opening your private space...</span>
        </div>
      </main>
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
    return (
      <main className="app-shell">
        <div className="loading-screen">
          <span>Loading your profile...</span>
        </div>
      </main>
    );
  }

  if (showSettings) {
    return (
      <SettingsScreen
        profile={profile}
        partner={partner}
        couple={couple}
        storedKey={storedKey}
        onBack={() => setShowSettings(false)}
        onOpenHardwareCheck={() => setShowHardwareCheck(true)}
        onSignOut={(clearLocalKey) => void handleSignOut(clearLocalKey)}
        onUnpaired={() => {
          setShowSettings(false);
          void loadAccountState(session.user.id);
        }}
        onAccountDeleted={() => {
          setShowSettings(false);
          setSession(null);
        }}
      />
    );
  }

  if (!couple || couple.status !== 'paired') {
    return (
      <PairingScreen
        profile={profile}
        couple={couple}
        incomingPairCode={incomingPairCode}
        onClearIncomingPairCode={clearIncomingPairCode}
        onPaired={() => void loadAccountState(session.user.id)}
        onSignOut={() => void handleSignOut(false)}
      />
    );
  }

  if (!storedKey || !aesKey) {
    return (
      <RecoveryRestoreScreen
        profile={profile}
        couple={couple}
        onRestored={() => void loadAccountState(session.user.id)}
        onOpenSettings={() => setShowSettings(true)}
        onSignOut={() => void handleSignOut(false)}
      />
    );
  }

  return (
    <HomeScreen
      profile={profile}
      partner={partner}
      couple={couple}
      storedKey={storedKey}
      aesKey={aesKey}
      onRecoverySaved={() => void loadAccountState(session.user.id)}
      onOpenSettings={() => setShowSettings(true)}
    />
  );
}

export default App;
