import { useEffect, useState } from 'react';
import { supabase, type SignupStatus } from '../lib/supabase';

interface AuthScreenProps {
  onAuthenticated: () => void;
  onOpenHardwareCheck: () => void;
  incomingPairCode: string | null;
}

export function AuthScreen({
  onAuthenticated,
  onOpenHardwareCheck,
  incomingPairCode,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [signupStatus, setSignupStatus] = useState<SignupStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedPair, setCopiedPair] = useState(false);

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      if (!supabase) return;
      setStatusLoading(true);
      try {
        const { data, error: rpcErr } = await supabase.rpc('get_signup_status');
        if (!active) return;
        if (!rpcErr && data) {
          const status = data as SignupStatus;
          setSignupStatus(status);
          if (status.signups_open && status.user_count === 0) {
            setMode('signup');
          } else if (!status.signups_open) {
            setMode('signin');
          }
        }
      } catch {
        // Leave default mode if status check fails transiently
      } finally {
        if (active) setStatusLoading(false);
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const signupsOpen = signupStatus?.signups_open ?? true;

  const handleCopyIncoming = async () => {
    if (!incomingPairCode) return;
    try {
      await navigator.clipboard.writeText(incomingPairCode);
      setCopiedPair(true);
      setTimeout(() => setCopiedPair(false), 2000);
    } catch {
      window.prompt('Copy this pairing code:', incomingPairCode);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setError(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = displayName.trim();

    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (mode === 'signup') {
      if (!trimmedName) {
        setError('Please enter your first name or nickname.');
        return;
      }
      if (password.length < 8) {
        setError('Use a password with at least 8 characters.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInErr) throw signInErr;
        onAuthenticated();
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: { display_name: trimmedName },
          },
        });
        if (signUpErr) throw signUpErr;

        if (!data.session) {
          setError(
            'Account created, waiting for email confirmation. Make sure "Confirm email" is turned OFF in Supabase Authentication → Providers → Email so Home Screen login works smoothly.',
          );
          return;
        }

        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const { error: profileErr } = await supabase.from('profiles').upsert({
          id: data.user!.id,
          display_name: trimmedName,
          timezone: tz,
        });
        if (profileErr) throw profileErr;

        onAuthenticated();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ios-app">
      <header className="ios-topbar">
        <div>
          <h1 className="ios-topbar-title">Kristance</h1>
          <p className="ios-topbar-sub">A private corner for just the two of you</p>
        </div>
      </header>
      <main className="ios-content centered">

      {incomingPairCode && (
        <div className="banner">
          <strong>Pairing invite detected</strong>
          If you opened this link in Safari, copy the pairing code below, then open Kristance from your <strong>Home Screen icon</strong>, sign in, and paste it under <em>Join Partner</em>.
          <div style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-secondary btn-full" onClick={() => void handleCopyIncoming()}>
              {copiedPair ? 'Copied Pairing Code!' : 'Copy Pairing Code'}
            </button>
          </div>
        </div>
      )}

      <section className="card">
        <div className="segmented" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            className={`seg-btn ${mode === 'signin' ? 'active' : ''}`}
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`seg-btn ${mode === 'signup' ? 'active' : ''}`}
            disabled={!signupsOpen}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        {!statusLoading && !signupsOpen && (
          <div className="notice notice-sage">
            Sign-ups are closed — this private Kristance space already has both accounts.
          </div>
        )}

        {error && <div className="notice notice-danger">{error}</div>}

        <form className="form-stack" onSubmit={(e) => void handleSubmit(e)}>
          {mode === 'signup' && (
            <label className="field-label">
              Your name
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. Kris"
                autoComplete="given-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </label>
          )}

          <label className="field-label">
            Email
            <input
              type="email"
              className="text-input-plain"
              placeholder="you@example.com"
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="field-label">
            Password
            <input
              type="password"
              className="text-input-plain"
              placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <p className="helper-text" style={{ textAlign: 'center' }}>
          {statusLoading
            ? 'Checking private instance status...'
            : signupsOpen
              ? `${signupStatus?.user_count ?? 0} of 2 accounts created · Closes automatically after pairing.`
              : 'Locked to 2 accounts · End-to-end encrypted.'}
        </p>
      </section>

      <div style={{ textAlign: 'center' }}>
        <button type="button" className="link-btn" onClick={onOpenHardwareCheck}>
          Open Step 0 iPhone Check
        </button>
      </div>
      </main>
    </div>
  );
}
