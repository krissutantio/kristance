import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  buildPairingPayload,
  buildPairingUrl,
  computeKeyFingerprint,
  generateCoupleKeyBytes,
  generateInviteCode,
  parsePairingInput,
  sha256Hex,
} from '../lib/crypto';
import { supabase, type Couple, type Profile } from '../lib/supabase';
import {
  clearPendingInvite,
  loadPendingInvite,
  saveCoupleKey,
  savePendingInvite,
  type StoredPendingInvite,
} from '../lib/vault';
import { QrScannerModal } from './QrScannerModal';

interface PairingScreenProps {
  profile: Profile;
  couple: Couple | null;
  incomingPairCode: string | null;
  onClearIncomingPairCode: () => void;
  onPaired: () => void;
  onSignOut: () => void;
}

export function PairingScreen({
  profile,
  couple,
  incomingPairCode,
  onClearIncomingPairCode,
  onPaired,
  onSignOut,
}: PairingScreenProps) {
  const isCreatorOfPending = Boolean(couple && couple.status === 'pending' && couple.partner_a_id === profile.id);
  const [tab, setTab] = useState<'invite' | 'join'>(
    incomingPairCode && !isCreatorOfPending ? 'join' : isCreatorOfPending ? 'invite' : 'invite',
  );

  const [pendingInvite, setPendingInvite] = useState<StoredPendingInvite | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [joinInput, setJoinInput] = useState(incomingPairCode ?? '');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (incomingPairCode && !isCreatorOfPending) {
      setJoinInput(incomingPairCode);
      setTab('join');
    }
  }, [incomingPairCode, isCreatorOfPending]);

  useEffect(() => {
    let active = true;
    loadPendingInvite()
      .then((stored) => {
        if (active && stored && isCreatorOfPending) {
          setPendingInvite(stored);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isCreatorOfPending]);

  useEffect(() => {
    let active = true;
    if (!pendingInvite) {
      setQrDataUrl(null);
      return;
    }
    const url = buildPairingUrl(window.location.origin, pendingInvite.inviteCode, pendingInvite.keyBytes);
    QRCode.toDataURL(url, {
      width: 440,
      margin: 2,
      color: { dark: '#2D2420', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [pendingInvite]);

  // Listen for partner accepting our pending invite in real time
  useEffect(() => {
    if (!supabase || !couple || couple.status !== 'pending' || couple.partner_a_id !== profile.id) {
      return;
    }
    const channel = supabase
      .channel(`pairing-${couple.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'couples',
          filter: `id=eq.${couple.id}`,
        },
        async (payload) => {
          const updated = payload.new as Couple;
          if (updated.status === 'paired') {
            const stored = await loadPendingInvite();
            if (stored) {
              await saveCoupleKey(updated.id, stored.keyBytes, stored.fingerprint, false);
              await clearPendingInvite();
            }
            onPaired();
          }
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [couple, profile.id, onPaired]);

  const handleCreateOrRegenerate = async (isRegenerate: boolean) => {
    if (!supabase) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const inviteCode = generateInviteCode();
      const keyBytes = generateCoupleKeyBytes();
      const inviteHash = await sha256Hex(inviteCode);
      const fingerprint = await computeKeyFingerprint(keyBytes);

      const rpcName = isRegenerate ? 'regenerate_couple_invite' : 'create_couple_invite';
      const { error: rpcErr } = await supabase.rpc(rpcName, {
        p_invite_code_hash: inviteHash,
        p_key_fingerprint: fingerprint,
      });
      if (rpcErr) throw rpcErr;

      const stored: StoredPendingInvite = {
        inviteCode,
        keyBytes,
        fingerprint,
        createdAt: new Date().toISOString(),
      };
      await savePendingInvite(stored);
      setPendingInvite(stored);
      setMessage(
        isRegenerate
          ? 'Generated a fresh invite code and encryption key.'
          : 'Invite ready! Share the QR code over FaceTime or send the link privately.',
      );
      onPaired(); // refreshes couple row in App while staying on PairingScreen because status='pending'
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create invite.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckStatus = async () => {
    if (!supabase || !couple) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const { data, error: fetchErr } = await supabase
        .from('couples')
        .select('*')
        .eq('id', couple.id)
        .single();
      if (fetchErr) throw fetchErr;
      const latest = data as Couple;
      if (latest.status === 'paired') {
        const stored = await loadPendingInvite();
        if (stored) {
          await saveCoupleKey(latest.id, stored.keyBytes, stored.fingerprint, false);
          await clearPendingInvite();
        }
        onPaired();
      } else {
        setMessage('Still waiting for your partner to accept the invite.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check pairing status.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(`${label} copied! Send it privately (like iMessage or Signal).`);
    } catch {
      window.prompt(`Copy ${label}:`, text);
    }
  };

  const handleJoin = async (rawOverride?: string) => {
    if (!supabase) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const parsed = parsePairingInput(rawOverride ?? joinInput);
      const inviteHash = await sha256Hex(parsed.inviteCode);
      const localFingerprint = await computeKeyFingerprint(parsed.keyBytes);

      const { data, error: rpcErr } = await supabase.rpc('accept_couple_invite', {
        p_invite_code_hash: inviteHash,
      });
      if (rpcErr) throw rpcErr;

      const joinedCouple = data as Couple;
      if (joinedCouple.key_fingerprint.toUpperCase() !== localFingerprint.toUpperCase()) {
        throw new Error('Encryption key fingerprint mismatch — please ask your partner for a fresh invite.');
      }

      await saveCoupleKey(joinedCouple.id, parsed.keyBytes, localFingerprint, false);
      onClearIncomingPairCode();
      onPaired();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not pair accounts.');
    } finally {
      setBusy(false);
    }
  };

  const handleQrScanned = useCallback(
    (value: string) => {
      setScannerOpen(false);
      setJoinInput(value);
      void handleJoin(value);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const pairingPayload = pendingInvite
    ? buildPairingPayload(pendingInvite.inviteCode, pendingInvite.keyBytes)
    : '';
  const pairingUrl = pendingInvite
    ? buildPairingUrl(window.location.origin, pendingInvite.inviteCode, pendingInvite.keyBytes)
    : '';

  return (
    <div className="ios-app">
      <header className="ios-topbar">
        <div>
          <h1 className="ios-topbar-title">Pair Together</h1>
          <p className="ios-topbar-sub">Signed in as {profile.display_name}</p>
        </div>
        <button type="button" className="icon-btn" onClick={onSignOut}>
          Sign Out
        </button>
      </header>
      <main className="ios-content">

      <section className="card">
        <div className="segmented" role="tablist" aria-label="Pairing method">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'invite'}
            className={`seg-btn ${tab === 'invite' ? 'active' : ''}`}
            onClick={() => {
              setTab('invite');
              setError(null);
            }}
          >
            Invite Partner
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'join'}
            className={`seg-btn ${tab === 'join' ? 'active' : ''}`}
            onClick={() => {
              setTab('join');
              setError(null);
            }}
          >
            Join Partner
          </button>
        </div>

        {error && <div className="notice notice-danger">{error}</div>}
        {message && <div className="notice notice-sage">{message}</div>}

        {tab === 'invite' && (
          <div className="form-stack">
            <p className="card-desc" style={{ marginTop: 0 }}>
              This creates a one-time pairing code and generates your private encryption key right on your iPhone. The server never sees the key.
            </p>

            {!isCreatorOfPending && (
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={busy}
                onClick={() => void handleCreateOrRegenerate(false)}
              >
                {busy ? 'Creating...' : 'Create One-Time Pairing Invite'}
              </button>
            )}

            {isCreatorOfPending && pendingInvite && (
              <>
                {qrDataUrl && (
                  <div className="qr-wrap">
                    <img src={qrDataUrl} alt="Kristance pairing QR code" className="qr-img" />
                    <span className="fingerprint-pill">Key ID: {pendingInvite.fingerprint}</span>
                  </div>
                )}

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleCopy(pairingPayload, 'Pairing code')}
                  >
                    Copy Pairing Code
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void handleCopy(pairingUrl, 'Pairing link')}
                  >
                    Copy Link
                  </button>
                </div>

                <p className="helper-text">
                  Long-distance tip: send via iMessage or Signal — your partner pastes it right inside their Kristance Home Screen app (or scans the QR code over FaceTime).
                </p>

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => void handleCheckStatus()}
                  >
                    Check Pairing Status
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => void handleCreateOrRegenerate(true)}
                  >
                    Regenerate Invite
                  </button>
                </div>
              </>
            )}

            {isCreatorOfPending && !pendingInvite && (
              <>
                <div className="notice notice-amber">
                  You already have a pending invite created on another browser or device, so its local encryption key isn&apos;t on this screen. Generate a fresh invite here if you need to re-share it.
                </div>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void handleCreateOrRegenerate(true)}
                  >
                    Regenerate Invite
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => void handleCheckStatus()}
                  >
                    Check Status
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'join' && (
          <div className="form-stack">
            <p className="card-desc" style={{ marginTop: 0 }}>
              Ask your partner to tap <strong>Invite Partner</strong>, then scan their QR code (even over FaceTime!) or paste their link/code below.
            </p>

            <button
              type="button"
              className="btn btn-secondary btn-full"
              disabled={busy}
              onClick={() => setScannerOpen(true)}
            >
              Scan QR Code
            </button>

            <label className="field-label">
              Pairing link or code
              <textarea
                className="textarea-input"
                placeholder="Paste https://.../#pair=... or the pairing code"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
              />
            </label>

            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={busy || !joinInput.trim()}
              onClick={() => void handleJoin()}
            >
              {busy ? 'Pairing...' : 'Pair Now'}
            </button>
          </div>
        )}
      </section>

      {scannerOpen && (
        <QrScannerModal onScan={handleQrScanned} onClose={() => setScannerOpen(false)} />
      )}
      </main>
    </div>
  );
}
