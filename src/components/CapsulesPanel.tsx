import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Download,
  Heart,
  ImagePlus,
  Lock,
  Mail,
  MailOpen,
  Plus,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CAPSULE_PRESETS,
  formatCapsuleCountdown,
  isCapsuleUnlocked,
  sortCapsules,
  type OpenWhenCapsulePayload,
} from '../lib/capsules';
import { decodeCapsulePayload } from '../lib/capsules';
import {
  addLocalOpenedCapsuleId,
  createCapsule,
  deleteCapsule,
  fetchCapsuleRows,
  readLocalOpenedCapsuleIds,
} from '../lib/capsulesApi';
import { loadDecryptedMediaBlob } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyPaperFlip, playCozySparkle } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import { saveBlobToDevice } from '../lib/media';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { ensurePetState, markCapsuleOpenedSynced } from '../lib/petApi';
import { parseOpenedCapsuleIds } from '../lib/petLogic';
import {
  formatError,
  supabase,
  type Couple,
  type EncryptedPing,
  type PetStateRow,
  type Profile,
} from '../lib/supabase';
import { useResumeRefresh } from '../lib/useResumeRefresh';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';

interface CapsulesPanelProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  aesKey: CryptoKey;
}

interface DecodedCapsule {
  row: EncryptedPing;
  payload: OpenWhenCapsulePayload;
}

type CapsuleFilter = 'for_you' | 'from_you' | 'all';

function useDecryptedCapsulePhoto(
  payload: Pick<OpenWhenCapsulePayload, 'photoPath' | 'photoIv' | 'photoMime'> | null,
  aesKey: CryptoKey,
) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  const path = payload?.photoPath;
  const iv = payload?.photoIv;
  const mime = payload?.photoMime || 'image/jpeg';

  useEffect(() => {
    if (!path || !iv) {
      setUrl(null);
      setBlob(null);
      setStatus('idle');
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setStatus('loading');
    setUrl(null);
    setBlob(null);

    void loadDecryptedMediaBlob({
      storagePath: path,
      iv,
      mimeType: mime,
      aesKey,
    })
      .then(({ blob: nextBlob }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(nextBlob);
        setBlob(nextBlob);
        setUrl(objectUrl);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, iv, mime, aesKey]);

  return { url, blob, status };
}

function CapsuleReaderPhoto({
  payload,
  aesKey,
  onSave,
}: {
  payload: OpenWhenCapsulePayload;
  aesKey: CryptoKey;
  onSave: (blob: Blob, title: string) => void;
}) {
  const { url, blob, status } = useDecryptedCapsulePhoto(payload, aesKey);
  if (!payload.photoPath || !payload.photoIv) return null;

  return (
    <div className="capsule-reader-photo-wrap">
      {status === 'ready' && url && blob ? (
        <>
          <img src={url} alt={payload.title} className="capsule-reader-photo" />
          <button
            type="button"
            className="map-photo-save-btn"
            onClick={() => onSave(blob, payload.title)}
          >
            <Download size={13} strokeWidth={2.4} aria-hidden="true" />
            <span>Save</span>
          </button>
        </>
      ) : status === 'error' ? (
        <div className="map-photo-offline">
          <WifiOff size={18} strokeWidth={2} aria-hidden="true" />
          <span>Photo not cached offline</span>
        </div>
      ) : (
        <div className="map-photo-skeleton" aria-label="Loading capsule photo" />
      )}
    </div>
  );
}

function formatLetterDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function sanitizeFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'open-when-photo'
  );
}

export function CapsulesPanel({ couple, profile, partner, aesKey }: CapsulesPanelProps) {
  const cacheKey = `capsules:${couple.id}`;
  const petCacheKey = `pet_state:${couple.id}`;
  const partnerName = partner?.display_name ?? 'Partner';

  const [rows, setRows] = useState<EncryptedPing[]>(
    () => readOfflineCache<EncryptedPing[]>(cacheKey) ?? [],
  );
  const [decodedMap, setDecodedMap] = useState<Record<string, OpenWhenCapsulePayload | null>>({});
  const [loading, setLoading] = useState(() => !readOfflineCache<EncryptedPing[]>(cacheKey));
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<CapsuleFilter>('for_you');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [localOpened, setLocalOpened] = useState<string[]>(() =>
    readLocalOpenedCapsuleIds(couple.id),
  );
  const [syncedOpened, setSyncedOpened] = useState<string[]>(() => {
    const cachedPet = readOfflineCache<PetStateRow>(petCacheKey);
    return parseOpenedCapsuleIds(cachedPet?.plushie_outfits);
  });

  const openedSet = useMemo(
    () => new Set<string>([...localOpened, ...syncedOpened]),
    [localOpened, syncedOpened],
  );

  // Reader modal state
  const [readingItem, setReadingItem] = useState<DecodedCapsule | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [draftPresetId, setDraftPresetId] = useState('miss_me');
  const [draftTitle, setDraftTitle] = useState(CAPSULE_PRESETS[0].label);
  const [draftMessage, setDraftMessage] = useState('');
  const [draftUnlockLocal, setDraftUnlockLocal] = useState('');
  const [draftPhotoFile, setDraftPhotoFile] = useState<File | null>(null);
  const [draftPhotoPreviewUrl, setDraftPhotoPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (draftPhotoPreviewUrl) URL.revokeObjectURL(draftPhotoPreviewUrl);
    };
  }, [draftPhotoPreviewUrl]);

  const refreshCapsules = useCallback(async () => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const [nextRows, petRow] = await Promise.all([
        fetchCapsuleRows(couple.id),
        ensurePetState(couple.id).catch(() => null),
      ]);
      setRows(nextRows);
      writeOfflineCache(cacheKey, nextRows);
      if (petRow) {
        writeOfflineCache(petCacheKey, petRow);
        setSyncedOpened(parseOpenedCapsuleIds(petRow.plushie_outfits));
      }
      setError(null);
    } catch (err) {
      if (rows.length === 0) {
        setError(formatError(err, 'Could not load your Open-When capsules.'));
      }
    } finally {
      setLoading(false);
    }
  }, [couple.id, cacheKey, petCacheKey, rows.length]);

  useResumeRefresh(() => {
    void refreshCapsules();
  });

  useEffect(() => {
    void refreshCapsules();
    if (!supabase) return;

    const channel = supabase
      .channel(`capsules-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'encrypted_pings', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const incoming = payload.new as EncryptedPing;
          setRows((prev) => {
            const next = [incoming, ...prev.filter((r) => r.id !== incoming.id)];
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'encrypted_pings', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (!id) return;
          setRows((prev) => {
            const next = prev.filter((r) => r.id !== id);
            writeOfflineCache(cacheKey, next);
            return next;
          });
          setReadingItem((curr) => (curr?.row.id === id ? null : curr));
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pet_state', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          if (!payload.new) return;
          const petRow = payload.new as PetStateRow;
          writeOfflineCache(petCacheKey, petRow);
          setSyncedOpened(parseOpenedCapsuleIds(petRow.plushie_outfits));
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, cacheKey, petCacheKey, refreshCapsules]);

  // Decrypt rows client-side (silently ignoring non-capsule legacy test pings)
  useEffect(() => {
    let active = true;
    const toDecode = rows.filter((r) => !(r.id in decodedMap));
    if (toDecode.length === 0) return;

    void Promise.all(
      toDecode.map(async (row) => {
        try {
          const raw = await decryptText(aesKey, {
            ciphertext: row.ciphertext,
            iv: row.iv,
          });
          return [row.id, decodeCapsulePayload(raw)] as const;
        } catch {
          return [row.id, null] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setDecodedMap((prev) => {
        const next = { ...prev };
        for (const [id, payload] of entries) {
          next[id] = payload;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [rows, decodedMap, aesKey]);

  const capsules = useMemo<DecodedCapsule[]>(() => {
    const out: DecodedCapsule[] = [];
    for (const row of rows) {
      const payload = decodedMap[row.id];
      if (payload) out.push({ row, payload });
    }
    return out;
  }, [rows, decodedMap]);

  const forYouCount = useMemo(
    () => capsules.filter((c) => c.row.sender_id !== profile.id).length,
    [capsules, profile.id],
  );
  const fromYouCount = useMemo(
    () => capsules.filter((c) => c.row.sender_id === profile.id).length,
    [capsules, profile.id],
  );

  const visibleCapsules = useMemo(() => {
    const filtered =
      filter === 'for_you'
        ? capsules.filter((c) => c.row.sender_id !== profile.id)
        : filter === 'from_you'
          ? capsules.filter((c) => c.row.sender_id === profile.id)
          : capsules;
    return sortCapsules(
      filtered.map((item) => ({
        ...item,
        id: item.row.id,
        senderId: item.row.sender_id,
        createdAt: item.row.created_at,
      })),
      profile.id,
      openedSet,
      nowMs,
    );
  }, [capsules, filter, profile.id, openedSet, nowMs]);

  const openComposer = () => {
    setDraftPresetId('miss_me');
    setDraftTitle(CAPSULE_PRESETS[0].label);
    setDraftMessage('');
    setDraftUnlockLocal('');
    setDraftPhotoFile(null);
    if (draftPhotoPreviewUrl) URL.revokeObjectURL(draftPhotoPreviewUrl);
    setDraftPhotoPreviewUrl(null);
    setComposerError(null);
    setComposerOpen(true);
  };

  const handleSelectPhoto = (file: File | null) => {
    if (draftPhotoPreviewUrl) URL.revokeObjectURL(draftPhotoPreviewUrl);
    if (!file) {
      setDraftPhotoFile(null);
      setDraftPhotoPreviewUrl(null);
      return;
    }
    setDraftPhotoFile(file);
    setDraftPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim() || 'Open when you miss me';
    const message = draftMessage.trim();
    if (!message) {
      setComposerError('Write a little letter before sealing this capsule.');
      return;
    }

    let unlockAt: string | null = null;
    if (draftUnlockLocal.trim()) {
      const parsed = new Date(draftUnlockLocal);
      if (!Number.isFinite(parsed.getTime())) {
        setComposerError('Pick a valid unlock date and time, or leave it blank.');
        return;
      }
      unlockAt = parsed.toISOString();
    }

    setSaving(true);
    setComposerError(null);
    try {
      const payload: OpenWhenCapsulePayload = {
        v: 1,
        kind: 'capsule',
        title,
        promptId: draftPresetId,
        message,
        unlockAt,
      };
      const created = await createCapsule({
        coupleId: couple.id,
        senderId: profile.id,
        payload,
        photoFile: draftPhotoFile,
        aesKey,
      });
      setRows((prev) => {
        const next = [created, ...prev.filter((r) => r.id !== created.id)];
        writeOfflineCache(cacheKey, next);
        return next;
      });
      playCozyPaperFlip();
      setComposerOpen(false);
      setFilter('from_you');
    } catch (err) {
      setComposerError(formatError(err, 'Could not seal your capsule.'));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenCapsule = (item: DecodedCapsule) => {
    setConfirmDeleteId(null);
    const isFromPartner = item.row.sender_id !== profile.id;
    const unlocked = isCapsuleUnlocked(item.payload, nowMs);
    const alreadyOpened = openedSet.has(item.row.id);

    if (isFromPartner && unlocked && !alreadyOpened) {
      playCozySparkle();
      fireCozyConfetti();
      setLocalOpened(addLocalOpenedCapsuleId(couple.id, item.row.id));
      setSyncedOpened((prev) => (prev.includes(item.row.id) ? prev : [...prev, item.row.id]));
      void markCapsuleOpenedSynced(couple.id, item.row.id).catch(() => {});
    } else {
      playCozyPaperFlip();
    }
    setReadingItem(item);
  };

  const handleDelete = async (item: DecodedCapsule) => {
    setDeletingId(item.row.id);
    setError(null);
    try {
      await deleteCapsule({
        id: item.row.id,
        photoPath: item.payload.photoPath,
      });
      setRows((prev) => {
        const next = prev.filter((r) => r.id !== item.row.id);
        writeOfflineCache(cacheKey, next);
        return next;
      });
      setConfirmDeleteId(null);
      setReadingItem(null);
    } catch (err) {
      setError(formatError(err, 'Could not delete capsule.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleSavePhoto = async (blob: Blob, title: string) => {
    try {
      await saveBlobToDevice(blob, `${sanitizeFilename(title)}.jpg`);
    } catch {
      // Ignore user cancel
    }
  };

  return (
    <>
      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      <section className="card" style={{ gap: 12 }}>
        <div className="card-header" style={{ alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="card-title">Open-When Capsules</h2>
            <p className="card-desc">
              Wax-sealed E2EE letters for hard days, flights &amp; future milestones.
            </p>
          </div>
          <button
            type="button"
            className="record-pill-btn compact-pill queue-add-btn"
            onClick={openComposer}
          >
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
            <span>Seal</span>
          </button>
        </div>

        <div className="memories-filter-pills" role="group" aria-label="Filter capsules">
          <button
            type="button"
            className={`memories-chip ${filter === 'for_you' ? 'active' : ''}`}
            onClick={() => setFilter('for_you')}
          >
            For You ({forYouCount})
          </button>
          <button
            type="button"
            className={`memories-chip ${filter === 'from_you' ? 'active' : ''}`}
            onClick={() => setFilter('from_you')}
          >
            From You ({fromYouCount})
          </button>
          <button
            type="button"
            className={`memories-chip ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({capsules.length})
          </button>
        </div>

        {loading && capsules.length === 0 ? (
          <p className="helper-text" style={{ textAlign: 'center', padding: '12px 0' }}>
            Checking your sealed letters...
          </p>
        ) : visibleCapsules.length === 0 ? (
          <div className="capsule-empty">
            <span className="capsule-empty-seal" aria-hidden="true">
              <Mail size={22} strokeWidth={1.8} />
            </span>
            <h3 className="card-title">
              {filter === 'for_you'
                ? `No sealed letters from ${partnerName} yet`
                : filter === 'from_you'
                  ? 'You haven’t sealed a letter yet'
                  : 'No Open-When capsules yet'}
            </h3>
            <p className="card-desc">
              Write an encrypted note for a moment when they’ll really need your words.
            </p>
            <button type="button" className="btn btn-primary" onClick={openComposer}>
              Seal a Letter
            </button>
          </div>
        ) : (
          <div className="capsule-list">
            {visibleCapsules.map((item) => {
              const isFromPartner = item.row.sender_id !== profile.id;
              const unlocked = isCapsuleUnlocked(item.payload, nowMs);
              const isOpened = openedSet.has(item.row.id);
              const isReadyToBreak = isFromPartner && unlocked && !isOpened;
              const countdown = formatCapsuleCountdown(item.payload.unlockAt, nowMs);

              const stateClass = isReadyToBreak
                ? 'ready'
                : !unlocked
                  ? 'locked'
                  : 'opened';

              return (
                <button
                  key={item.row.id}
                  type="button"
                  className={`capsule-card ${stateClass}`}
                  onClick={() => handleOpenCapsule(item)}
                >
                  <span className={`capsule-seal ${stateClass}`} aria-hidden="true">
                    {!unlocked ? (
                      <Lock size={17} strokeWidth={2.2} />
                    ) : isReadyToBreak ? (
                      <Heart size={18} fill="currentColor" strokeWidth={2} />
                    ) : (
                      <MailOpen size={17} strokeWidth={2} />
                    )}
                  </span>

                  <span className="capsule-card-body">
                    <span className="capsule-card-title">{item.payload.title}</span>
                    <span className="capsule-card-meta">
                      {isFromPartner ? `From ${partnerName}` : 'From you'}
                      {' · '}
                      {!unlocked
                        ? countdown
                        : isReadyToBreak
                          ? 'Tap to break seal'
                          : isOpened
                            ? `Unsealed · ${formatLetterDate(item.row.created_at)}`
                            : formatLetterDate(item.row.created_at)}
                    </span>
                  </span>

                  {item.payload.photoPath && unlocked && (isOpened || !isFromPartner) && (
                    <span className="capsule-photo-badge" aria-label="Includes photo">
                      Photo
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Reader Sheet */}
      <AnimatePresence>
        {readingItem && (() => {
          const isMine = readingItem.row.sender_id === profile.id;
          const unlocked = isCapsuleUnlocked(readingItem.payload, nowMs);
          const lockedForRecipient = !isMine && !unlocked;
          const confirming = confirmDeleteId === readingItem.row.id;

          return (
            <IosSheet
              key={readingItem.row.id}
              ariaLabel={readingItem.payload.title}
              onClose={() => {
                setConfirmDeleteId(null);
                setReadingItem(null);
              }}
              header={
                <ModalHeader
                  title={readingItem.payload.title}
                  subtitle={`${isMine ? 'Sealed by you' : `From ${partnerName}`} · ${formatLetterDate(readingItem.row.created_at)}`}
                  leftLabel="Close"
                  leftIcon="close"
                  onLeftClick={() => {
                    setConfirmDeleteId(null);
                    setReadingItem(null);
                  }}
                />
              }
            >
              <div className="capsule-reader-content">
                {lockedForRecipient ? (
                  <div className="capsule-locked-panel">
                    <span className="capsule-seal locked large" aria-hidden="true">
                      <Lock size={24} strokeWidth={2.2} />
                    </span>
                    <h3 className="card-title">Still sealed with wax</h3>
                    <p className="card-desc">
                      {formatCapsuleCountdown(readingItem.payload.unlockAt, nowMs)}. Come back when the seal opens to read {partnerName}&apos;s letter.
                    </p>
                  </div>
                ) : (
                  <>
                    {!unlocked && isMine && (
                      <div className="notice notice-amber">
                        Still locked for {partnerName} · {formatCapsuleCountdown(readingItem.payload.unlockAt, nowMs)}
                      </div>
                    )}

                    <article className="capsule-stationery">
                      <p className="capsule-stationery-greeting">{readingItem.payload.title}</p>
                      <p className="capsule-stationery-body">{readingItem.payload.message}</p>
                      <p className="capsule-stationery-sign">
                        — {isMine ? profile.display_name : partnerName}
                      </p>
                    </article>

                    <CapsuleReaderPhoto
                      payload={readingItem.payload}
                      aesKey={aesKey}
                      onSave={(blob, title) => void handleSavePhoto(blob, title)}
                    />
                  </>
                )}

                {isMine && (
                  <div className="capsule-reader-actions">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={deletingId === readingItem.row.id}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={deletingId === readingItem.row.id}
                          onClick={() => void handleDelete(readingItem)}
                        >
                          <Trash2 size={15} strokeWidth={2.2} aria-hidden="true" />
                          <span>{deletingId === readingItem.row.id ? 'Deleting...' : 'Confirm Delete'}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary btn-full"
                        onClick={() => setConfirmDeleteId(readingItem.row.id)}
                      >
                        <Trash2 size={15} strokeWidth={2.2} aria-hidden="true" />
                        <span>Delete Capsule</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </IosSheet>
          );
        })()}
      </AnimatePresence>

      {/* Seal Composer Sheet */}
      <AnimatePresence>
        {composerOpen && (
          <IosSheet
            ariaLabel="Seal an Open-When capsule"
            onClose={() => !saving && setComposerOpen(false)}
            dismissible={!saving}
            header={
              <ModalHeader
                title="Seal a Capsule"
                subtitle="Encrypted before leaving your iPhone"
                leftLabel="Cancel"
                leftIcon="close"
                leftDisabled={saving}
                onLeftClick={() => setComposerOpen(false)}
              />
            }
          >
            <form className="capsule-composer-form" onSubmit={(e) => void handleCreate(e)}>
              {composerError && (
                <div className="notice notice-danger" role="alert">
                  {composerError}
                </div>
              )}

              <div className="capsule-preset-strip" role="group" aria-label="Open-when presets">
                {CAPSULE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`memories-chip ${draftPresetId === preset.id ? 'active' : ''}`}
                    onClick={() => {
                      setDraftPresetId(preset.id);
                      setDraftTitle(preset.id === 'custom' ? 'Open when ' : preset.label);
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <label className="field-label">
                Label on the envelope
                <input
                  type="text"
                  className="text-input-plain"
                  maxLength={120}
                  placeholder="Open when you miss me"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
              </label>

              <label className="field-label">
                Your letter
                <textarea
                  className="text-input-plain capsule-textarea"
                  rows={6}
                  maxLength={2000}
                  placeholder={`Write something warm for ${partnerName}...`}
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                />
              </label>

              <label className="field-label">
                Unlock date &amp; time (optional)
                <div className="capsule-date-row">
                  <input
                    type="datetime-local"
                    className="text-input-plain"
                    value={draftUnlockLocal}
                    onChange={(e) => setDraftUnlockLocal(e.target.value)}
                  />
                  {draftUnlockLocal && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setDraftUnlockLocal('')}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <span className="helper-text">Leave blank so {partnerName} can break the seal anytime.</span>
              </label>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="sr-only-file-input"
                onChange={(e) => {
                  const picked = e.target.files?.[0] ?? null;
                  handleSelectPhoto(picked);
                  e.target.value = '';
                }}
              />

              {draftPhotoPreviewUrl ? (
                <div className="capsule-draft-photo">
                  <img src={draftPhotoPreviewUrl} alt="Attached keepsake preview" />
                  <button
                    type="button"
                    className="capsule-draft-photo-remove"
                    aria-label="Remove attached photo"
                    onClick={() => handleSelectPhoto(null)}
                  >
                    <X size={16} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={() => photoInputRef.current?.click()}
                >
                  <ImagePlus size={16} strokeWidth={2.2} aria-hidden="true" />
                  <span>Tuck in a photo (optional)</span>
                </button>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={saving || !draftMessage.trim()}
              >
                <Heart size={16} strokeWidth={2.2} aria-hidden="true" />
                <span>{saving ? 'Sealing...' : 'Seal Capsule'}</span>
              </button>
            </form>
          </IosSheet>
        )}
      </AnimatePresence>
    </>
  );
}
