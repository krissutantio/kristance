import { useEffect, useState } from 'react';
import { decryptText, encodeRecoveryCode, encryptText } from '../lib/crypto';
import { supabase, type Couple, type EncryptedPing, type Profile } from '../lib/supabase';
import { markRecoverySaved, type StoredCoupleKey } from '../lib/vault';

interface HomeScreenProps {
  profile: Profile;
  partner: Profile | null;
  couple: Couple;
  storedKey: StoredCoupleKey;
  aesKey: CryptoKey;
  onRecoverySaved: () => void;
  onOpenSettings: () => void;
}

interface DecryptedPing {
  id: string;
  sender_id: string;
  plaintext: string | null;
  ciphertext: string;
  iv: string;
  created_at: string;
  error?: string;
}

export function HomeScreen({
  profile,
  partner,
  couple,
  storedKey,
  aesKey,
  onRecoverySaved,
  onOpenSettings,
}: HomeScreenProps) {
  const [recoveryCode, setRecoveryCode] = useState<string>('');
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pings, setPings] = useState<DecryptedPing[]>([]);
  const [expandedCipherId, setExpandedCipherId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    encodeRecoveryCode(storedKey.keyBytes)
      .then((code) => {
        if (active) setRecoveryCode(code);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storedKey.keyBytes]);

  const decryptRow = async (row: EncryptedPing): Promise<DecryptedPing> => {
    try {
      const plaintext = await decryptText(aesKey, {
        ciphertext: row.ciphertext,
        iv: row.iv,
      });
      return {
        id: row.id,
        sender_id: row.sender_id,
        plaintext,
        ciphertext: row.ciphertext,
        iv: row.iv,
        created_at: row.created_at,
      };
    } catch {
      return {
        id: row.id,
        sender_id: row.sender_id,
        plaintext: null,
        ciphertext: row.ciphertext,
        iv: row.iv,
        created_at: row.created_at,
        error: 'Could not decrypt with current key.',
      };
    }
  };

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    const loadPings = async () => {
      const { data, error: fetchErr } = await supabase!
        .from('encrypted_pings')
        .select('*')
        .eq('couple_id', couple.id)
        .order('created_at', { ascending: false })
        .limit(20);
      if (fetchErr || !data || !active) return;
      const decrypted = await Promise.all((data as EncryptedPing[]).map(decryptRow));
      if (active) setPings(decrypted);
    };

    void loadPings();

    const channel = supabase
      .channel(`pings-${couple.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'encrypted_pings',
          filter: `couple_id=eq.${couple.id}`,
        },
        async (payload) => {
          const decoded = await decryptRow(payload.new as EncryptedPing);
          setPings((prev) => {
            if (prev.some((p) => p.id === decoded.id)) return prev;
            return [decoded, ...prev];
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'encrypted_pings',
          filter: `couple_id=eq.${couple.id}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (deletedId) {
            setPings((prev) => prev.filter((p) => p.id !== deletedId));
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple.id, aesKey]);

  const handleCopyRecovery = async () => {
    if (!recoveryCode) return;
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopiedRecovery(true);
      setTimeout(() => setCopiedRecovery(false), 2000);
    } catch {
      window.prompt('Copy your recovery code:', recoveryCode);
    }
  };

  const handleConfirmSaved = async () => {
    await markRecoverySaved(couple.id);
    onRecoverySaved();
  };

  const handleSendPing = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    const text = draft.trim();
    if (!text) return;
    setError(null);
    setSending(true);
    try {
      const encrypted = await encryptText(aesKey, text);
      const { data, error: insertErr } = await supabase
        .from('encrypted_pings')
        .insert({
          couple_id: couple.id,
          sender_id: profile.id,
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
        })
        .select()
        .single();
      if (insertErr) throw insertErr;
      setDraft('');
      const decoded = await decryptRow(data as EncryptedPing);
      setPings((prev) => (prev.some((p) => p.id === decoded.id) ? prev : [decoded, ...prev]));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send encrypted note.');
    } finally {
      setSending(false);
    }
  };

  const handleDeletePing = async (id: string) => {
    if (!supabase) return;
    const { error: delErr } = await supabase.from('encrypted_pings').delete().eq('id', id);
    if (!delErr) {
      setPings((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const coupleTitle = partner ? `${profile.display_name} & ${partner.display_name}` : profile.display_name;

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div>
          <h1 className="top-bar-title">{coupleTitle}</h1>
          <p className="top-bar-sub">
            <span className="fingerprint-pill">End-to-End Encrypted · {storedKey.fingerprint}</span>
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onOpenSettings}>
          Settings
        </button>
      </header>

      {!storedKey.recoverySaved && recoveryCode && (
        <section className="card" style={{ borderColor: '#ecd9b2', background: '#fffaf0' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Save your recovery code</h2>
              <p className="card-desc">
                Keep this in Apple Passwords or a safe note. If you ever get a new iPhone or iOS clears app storage, this is the only way to unlock your encrypted moments.
              </p>
            </div>
          </div>

          <div className="mono-box">{recoveryCode}</div>

          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => void handleCopyRecovery()}>
              {copiedRecovery ? 'Copied!' : 'Copy Recovery Code'}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void handleConfirmSaved()}>
              I saved it safely
            </button>
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Private Encrypted Check</h2>
            <p className="card-desc">
              Send a quick hello to verify both phones encrypt &amp; decrypt in real time. Tap <em>Server view</em> to confirm Supabase only sees scrambled data.
            </p>
          </div>
        </div>

        {error && <div className="notice notice-danger">{error}</div>}

        <form className="form-stack" onSubmit={(e) => void handleSendPing(e)}>
          <input
            type="text"
            className="text-input-plain"
            placeholder="Write a quick hello..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={280}
          />
          <button type="submit" className="btn btn-primary btn-full" disabled={sending || !draft.trim()}>
            {sending ? 'Encrypting & sending...' : 'Send Encrypted Hello'}
          </button>
        </form>

        {pings.length === 0 ? (
          <p className="helper-text" style={{ textAlign: 'center', padding: '8px 0 2px' }}>
            No encrypted notes yet — send the first one!
          </p>
        ) : (
          <div className="ping-list">
            {pings.map((ping) => {
              const isMine = ping.sender_id === profile.id;
              const senderName = isMine ? profile.display_name : partner?.display_name ?? 'Partner';
              const showCipher = expandedCipherId === ping.id;
              const timeLabel = new Date(ping.created_at).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              });

              return (
                <article key={ping.id} className={`ping-item ${isMine ? 'mine' : ''}`}>
                  <div className="ping-meta">
                    <strong>{senderName}</strong>
                    <span>{timeLabel}</span>
                  </div>
                  <div className="ping-body">
                    {ping.plaintext ?? <em style={{ color: 'var(--danger)' }}>{ping.error}</em>}
                  </div>
                  {showCipher && (
                    <div className="mono-box">
                      <strong>What Supabase stores:</strong>
                      <br />
                      ciphertext: {ping.ciphertext}
                      <br />
                      iv: {ping.iv}
                    </div>
                  )}
                  <div className="ping-actions">
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setExpandedCipherId(showCipher ? null : ping.id)}
                    >
                      {showCipher ? 'Hide server view' : 'Server view'}
                    </button>
                    <button
                      type="button"
                      className="link-btn danger"
                      onClick={() => void handleDeletePing(ping.id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Coming up next</h2>
            <p className="card-desc">Once Step 1 is confirmed on both iPhones, we&apos;ll unlock these one step at a time:</p>
          </div>
        </div>
        <div className="upcoming-grid">
          <div className="upcoming-tile">
            <strong>Hourly Vlogs</strong>
            Step 2–3
          </div>
          <div className="upcoming-tile">
            <strong>Visit Countdown</strong>
            Step 4
          </div>
          <div className="upcoming-tile">
            <strong>Outfit of the Day</strong>
            Step 4
          </div>
          <div className="upcoming-tile">
            <strong>Plushie Crew</strong>
            Step 5 (all 10 kids!)
          </div>
        </div>
      </section>
    </main>
  );
}
