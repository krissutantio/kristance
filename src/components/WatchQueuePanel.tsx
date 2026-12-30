import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue } from 'motion/react';
import {
  Check,
  ChevronDown,
  ExternalLink,
  Film,
  Headphones,
  Music,
  Pencil,
  Play,
  PlayCircle,
  Plus,
  Shuffle,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { fireCozyConfetti } from '../lib/confetti';
import { decryptText } from '../lib/crypto';
import { readOfflineCache, writeOfflineCache } from '../lib/offlineCache';
import { ensurePetState, saveWatchPickMeta } from '../lib/petApi';
import { parseWatchPickMeta, type WatchPickMeta } from '../lib/petLogic';
import { formatError, supabase, type Couple, type PetStateRow, type Profile, type WatchQueueRow } from '../lib/supabase';
import { useLiveCoupleDate, useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { useResumeRefresh } from '../lib/useResumeRefresh';
import {
  WATCH_MEDIA_OPTIONS,
  WATCH_PLATFORM_PRESETS,
  decodeWatchQueuePayload,
  detectPlatformFromUrl,
  filterWatchQueueItems,
  getAverageRating,
  getMediaOption,
  pickRandomQueueItem,
  sanitizeSafeUrl,
  sortWatchQueueItems,
  type WatchMediaType,
  type WatchQueueFilterTab,
  type WatchQueuePayload,
  type WatchQueueStatus,
} from '../lib/watchQueue';
import {
  createWatchQueueItem,
  deleteWatchQueueItem,
  fetchWatchQueueItems,
  updateWatchQueueItem,
} from '../lib/watchQueueApi';
import { IosSheet } from './IosSheet';
import { GlidingTabs } from './GlidingTabs';
import { ModalHeader } from './ModalHeader';
import { playCozyChime, playCozyTick } from '../lib/cozyAudio';

interface WatchQueuePanelProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  aesKey: CryptoKey;
}

interface DecryptedQueueItem {
  row: WatchQueueRow;
  payload: WatchQueuePayload;
}

const REEL_ROW_HEIGHT = 40;
const REEL_LENGTH = 24;

function MediaGlyph({ type, size = 15 }: { type: WatchMediaType; size?: number }) {
  const props = { size, strokeWidth: 2.1, 'aria-hidden': true as const };
  switch (type) {
    case 'movie':
      return <Film {...props} />;
    case 'show':
      return <Tv {...props} />;
    case 'music':
      return <Music {...props} />;
    case 'podcast':
      return <Headphones {...props} />;
    case 'video':
      return <PlayCircle {...props} />;
  }
}

export function WatchQueuePanel({ couple, profile, partner, aesKey }: WatchQueuePanelProps) {
  const cacheKey = `watch_queue:${couple.id}`;
  const [rows, setRows] = useState<WatchQueueRow[]>(() =>
    readOfflineCache<WatchQueueRow[]>(cacheKey) ?? [],
  );
  const [decryptedMap, setDecryptedMap] = useState<Record<string, WatchQueuePayload>>({});
  const [loading, setLoading] = useState(() => !readOfflineCache<WatchQueueRow[]>(cacheKey));

  const [tab, setTab] = useState<WatchQueueFilterTab>('queue');
  const [mediaFilter, setMediaFilter] = useState<'all' | WatchMediaType>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const liveMyTz = useLiveDeviceTimezone();
  const coupleDate = useLiveCoupleDate(liveMyTz, partner?.timezone);
  const [pickedMeta, setPickedMeta] = useState<WatchPickMeta | null>(() => {
    try {
      const petCached = readOfflineCache<PetStateRow>(`pet_state:${couple.id}`);
      const fromPet = parseWatchPickMeta(petCached?.plushie_outfits);
      if (fromPet && fromPet.date === coupleDate) return fromPet;
      const raw = window.localStorage.getItem(`kristance_tonight_pick:${couple.id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { date?: string; id?: string; by?: string };
      if (parsed?.date === coupleDate && typeof parsed.id === 'string') {
        return { id: parsed.id, date: parsed.date, by: parsed.by || profile.id };
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const pickedId = pickedMeta && pickedMeta.date === coupleDate ? pickedMeta.id : null;
  const setPickedId = useCallback(
    (nextId: string | null) => {
      const nextMeta = nextId ? { id: nextId, date: coupleDate, by: profile.id } : null;
      setPickedMeta(nextMeta);
      void saveWatchPickMeta(couple.id, nextMeta).catch(() => {});
    },
    [couple.id, coupleDate, profile.id],
  );

  // Sync Tonight's Pick across both phones via pet_state Realtime (zero SQL migrations)
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void ensurePetState(couple.id)
      .then((row) => {
        if (!active) return;
        writeOfflineCache(`pet_state:${couple.id}`, row);
        const meta = parseWatchPickMeta(row.plushie_outfits);
        setPickedMeta(meta && meta.date === coupleDate ? meta : null);
      })
      .catch(() => {});

    const channel = supabase
      .channel(`watch-pick-${couple.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pet_state', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          if (!payload.new) return;
          const row = payload.new as PetStateRow;
          writeOfflineCache(`pet_state:${couple.id}`, row);
          const meta = parseWatchPickMeta(row.plushie_outfits);
          setPickedMeta(meta && meta.date === coupleDate ? meta : null);
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase?.removeChannel(channel);
    };
  }, [couple.id, coupleDate]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [reelStrip, setReelStrip] = useState<DecryptedQueueItem[]>([]);
  const reelY = useMotionValue(0);
  const spinControlsRef = useRef<ReturnType<typeof animate> | null>(null);
  const spinUnsubRef = useRef<(() => void) | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const pendingChosenRef = useRef<string | null>(null);

  const stopSpin = useCallback(() => {
    if (spinControlsRef.current) {
      spinControlsRef.current.stop();
      spinControlsRef.current = null;
    }
    if (spinUnsubRef.current) {
      spinUnsubRef.current();
      spinUnsubRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopSpin();
  }, [stopSpin]);

  useEffect(() => {
    if (!isSpinning || reelStrip.length < 3) return;

    reelY.set(0);
    const targetIdx = reelStrip.length - 2;
    const targetY = -(targetIdx - 1) * REEL_ROW_HEIGHT;
    let lastTickIdx = 1;

    spinUnsubRef.current = reelY.on('change', (latest) => {
      const centeredIdx = Math.round(-latest / REEL_ROW_HEIGHT) + 1;
      if (centeredIdx > lastTickIdx) {
        lastTickIdx = centeredIdx;
        playCozyTick();
      }
    });

    spinControlsRef.current = animate(reelY, targetY, {
      duration: 2.15,
      ease: [0.1, 0.88, 0.18, 1],
      onComplete: () => {
        spinUnsubRef.current?.();
        spinUnsubRef.current = null;
        spinControlsRef.current = null;
        settleTimerRef.current = window.setTimeout(() => {
          settleTimerRef.current = null;
          const winnerId = pendingChosenRef.current;
          pendingChosenRef.current = null;
          setIsSpinning(false);
          setReelStrip([]);
          if (winnerId) {
            setPickedId(winnerId);
            playCozyChime();
            fireCozyConfetti();
          }
        }, 300);
      },
    });

    return () => stopSpin();
  }, [isSpinning, reelStrip, reelY, stopSpin]);

  useEffect(() => {
    const key = `kristance_tonight_pick:${couple.id}`;
    try {
      if (pickedMeta && pickedMeta.date === coupleDate) {
        window.localStorage.setItem(key, JSON.stringify(pickedMeta));
      } else {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }, [couple.id, pickedMeta, coupleDate]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit modal state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<WatchQueueRow | null>(null);
  const [editingOriginalPayload, setEditingOriginalPayload] = useState<WatchQueuePayload | null>(null);
  const [draftType, setDraftType] = useState<WatchMediaType>('movie');
  const [draftStatus, setDraftStatus] = useState<WatchQueueStatus>('queued');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftLink, setDraftLink] = useState('');
  const [draftPlatform, setDraftPlatform] = useState('');
  const [draftProgress, setDraftProgress] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDeleteId(null);
  }, [expandedId]);

  const refreshItems = useCallback(async () => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false);
      return;
    }
    try {
      const next = await fetchWatchQueueItems(couple.id);
      setRows(next);
      writeOfflineCache(cacheKey, next);
    } catch (err) {
      if (rows.length === 0) {
        setError(formatError(err, 'Could not load your shared queue.'));
      }
    } finally {
      setLoading(false);
    }
  }, [couple.id, cacheKey, rows.length]);

  useResumeRefresh(() => {
    void refreshItems();
    if (supabase) {
      void ensurePetState(couple.id)
        .then((row) => {
          writeOfflineCache(`pet_state:${couple.id}`, row);
          const meta = parseWatchPickMeta(row.plushie_outfits);
          setPickedMeta(meta && meta.date === coupleDate ? meta : null);
        })
        .catch(() => {});
    }
  });

  useEffect(() => {
    void refreshItems();
    if (!supabase) return;

    const channel = supabase
      .channel(`watch-queue-${couple.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'watch_queue_items', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const incoming = payload.new as WatchQueueRow;
          setRows((prev) => {
            const next = [incoming, ...prev.filter((r) => r.id !== incoming.id)];
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'watch_queue_items', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const updated = payload.new as WatchQueueRow;
          setRows((prev) => {
            const next = prev.map((r) => (r.id === updated.id ? updated : r));
            writeOfflineCache(cacheKey, next);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'watch_queue_items', filter: `couple_id=eq.${couple.id}` },
        (payload) => {
          const id = (payload.old as { id?: string }).id;
          if (!id) return;
          setRows((prev) => {
            const next = prev.filter((r) => r.id !== id);
            writeOfflineCache(cacheKey, next);
            return next;
          });
          setExpandedId((curr) => (curr === id ? null : curr));
          setPickedMeta((curr) => {
            if (curr?.id === id) {
              void saveWatchPickMeta(couple.id, null).catch(() => {});
              return null;
            }
            return curr;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couple.id, cacheKey]);

  // Decrypt payloads keyed by id + iv
  useEffect(() => {
    let active = true;
    const missing = rows.filter((r) => !decryptedMap[`${r.id}:${r.payload_iv}`]);
    if (missing.length === 0) return;

    void Promise.all(
      missing.map(async (row) => {
        try {
          const raw = await decryptText(aesKey, {
            ciphertext: row.payload_ciphertext,
            iv: row.payload_iv,
          });
          return [`${row.id}:${row.payload_iv}`, decodeWatchQueuePayload(raw)] as const;
        } catch {
          const fallback: WatchQueuePayload = { v: 1, title: 'Locked item' };
          return [`${row.id}:${row.payload_iv}`, fallback] as const;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setDecryptedMap((prev) => {
        const next = { ...prev };
        for (const [k, v] of entries) next[k] = v;
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [rows, aesKey, decryptedMap]);

  const allItems: DecryptedQueueItem[] = useMemo(
    () =>
      rows.map((row) => ({
        row,
        payload: decryptedMap[`${row.id}:${row.payload_iv}`] ?? {
          v: 1 as const,
          title: 'Decrypting...',
        },
      })),
    [rows, decryptedMap],
  );

  const visibleItems = useMemo(
    () => sortWatchQueueItems(filterWatchQueueItems(allItems, tab, mediaFilter), tab),
    [allItems, tab, mediaFilter],
  );

  const inProgressCount = rows.filter((r) => r.status === 'in_progress').length;
  const queuedCount = rows.filter((r) => r.status === 'queued').length;
  const doneCount = rows.filter((r) => r.status === 'done').length;
  const queueTotalCount = inProgressCount + queuedCount;

  const pickedItem = useMemo(
    () => (pickedId ? visibleItems.find((i) => i.row.id === pickedId) ?? null : null),
    [pickedId, visibleItems],
  );

  const authorName = (userId: string) => {
    if (userId === profile.id) return profile.display_name;
    return partner?.display_name ?? 'Partner';
  };

  const openNewItem = () => {
    setEditingRow(null);
    setEditingOriginalPayload(null);
    setDraftType(mediaFilter === 'all' ? 'movie' : mediaFilter);
    setDraftStatus('queued');
    setDraftTitle('');
    setDraftLink('');
    setDraftPlatform('');
    setDraftProgress('');
    setDraftNote('');
    setSheetError(null);
    setSheetOpen(true);
  };

  const openEditItem = (item: DecryptedQueueItem) => {
    setEditingRow(item.row);
    setEditingOriginalPayload(item.payload);
    setDraftType(item.row.media_type);
    setDraftStatus(item.row.status);
    setDraftTitle(item.payload.title);
    setDraftLink(item.payload.link ?? '');
    setDraftPlatform(item.payload.platform ?? '');
    setDraftProgress(item.payload.progress ?? '');
    setDraftNote(item.payload.note ?? '');
    setSheetError(null);
    setSheetOpen(true);
  };

  const handleSave = async () => {
    if (!draftTitle.trim()) {
      setSheetError('Add a title so you both know what to queue up.');
      return;
    }
    const cleanLink = sanitizeSafeUrl(draftLink);
    if (draftLink.trim() && !cleanLink) {
      setSheetError('That link does not look valid — paste an https:// URL or leave it blank.');
      return;
    }
    setSheetError(null);
    setSaving(true);

    const detectedPlatform = draftPlatform.trim() || detectPlatformFromUrl(cleanLink);
    const payload: WatchQueuePayload = {
      v: 1,
      title: draftTitle.trim(),
      note: draftNote.trim() || undefined,
      link: cleanLink || undefined,
      platform: detectedPlatform || undefined,
      progress: draftProgress.trim() || undefined,
      ratings: editingOriginalPayload?.ratings,
    };

    try {
      if (editingRow) {
        const updated = await updateWatchQueueItem({
          itemId: editingRow.id,
          mediaType: draftType,
          status: draftStatus,
          payload,
          completedAt: editingRow.completed_at,
          aesKey,
        });
        setDecryptedMap((prev) => ({
          ...prev,
          [`${updated.id}:${updated.payload_iv}`]: payload,
        }));
        setRows((prev) => {
          const next = prev.map((r) => (r.id === updated.id ? updated : r));
          writeOfflineCache(cacheKey, next);
          return next;
        });
        if (draftStatus === 'done' && editingRow.status !== 'done') {
          fireCozyConfetti();
        }
        setExpandedId(updated.id);
      } else {
        const created = await createWatchQueueItem({
          coupleId: couple.id,
          userId: profile.id,
          mediaType: draftType,
          status: draftStatus,
          payload,
          aesKey,
        });
        setDecryptedMap((prev) => ({
          ...prev,
          [`${created.id}:${created.payload_iv}`]: payload,
        }));
        setRows((prev) => {
          const next = [created, ...prev.filter((r) => r.id !== created.id)];
          writeOfflineCache(cacheKey, next);
          return next;
        });
        if (draftStatus === 'done') setTab('done');
        else setTab('queue');
        setExpandedId(created.id);
      }
      setSheetOpen(false);
    } catch (err) {
      setSheetError(formatError(err, 'Could not save item.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSetStatus = async (item: DecryptedQueueItem, nextStatus: WatchQueueStatus) => {
    if (item.row.status === nextStatus) return;
    setError(null);
    setBusyId(item.row.id);
    try {
      const updated = await updateWatchQueueItem({
        itemId: item.row.id,
        mediaType: item.row.media_type,
        status: nextStatus,
        payload: item.payload,
        completedAt: item.row.completed_at,
        aesKey,
      });
      setDecryptedMap((prev) => ({
        ...prev,
        [`${updated.id}:${updated.payload_iv}`]: item.payload,
      }));
      setRows((prev) => {
        const next = prev.map((r) => (r.id === updated.id ? updated : r));
        writeOfflineCache(cacheKey, next);
        return next;
      });
      if (nextStatus === 'done') {
        fireCozyConfetti();
        playCozyChime();
        if (pickedId === item.row.id) setPickedId(null);
      }
    } catch (err) {
      setError(formatError(err, 'Could not update status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRate = async (item: DecryptedQueueItem, score: number) => {
    setError(null);
    setBusyId(item.row.id);
    const nextRatings = {
      ...(item.payload.ratings ?? {}),
      [profile.id]: score,
    };
    const nextPayload: WatchQueuePayload = {
      ...item.payload,
      ratings: nextRatings,
    };
    try {
      const updated = await updateWatchQueueItem({
        itemId: item.row.id,
        mediaType: item.row.media_type,
        status: item.row.status,
        payload: nextPayload,
        completedAt: item.row.completed_at,
        aesKey,
      });
      setDecryptedMap((prev) => ({
        ...prev,
        [`${updated.id}:${updated.payload_iv}`]: nextPayload,
      }));
      setRows((prev) => {
        const next = prev.map((r) => (r.id === updated.id ? updated : r));
        writeOfflineCache(cacheKey, next);
        return next;
      });
    } catch (err) {
      setError(formatError(err, 'Could not save rating.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      await deleteWatchQueueItem(id);
      setRows((prev) => {
        const next = prev.filter((r) => r.id !== id);
        writeOfflineCache(cacheKey, next);
        return next;
      });
      setConfirmDeleteId(null);
      if (expandedId === id) setExpandedId(null);
      if (pickedId === id) setPickedId(null);
    } catch (err) {
      setError(formatError(err, 'Could not remove item.'));
    } finally {
      setBusyId(null);
    }
  };

  const spinPool = useMemo(
    () => visibleItems.filter((i) => i.row.status !== 'done'),
    [visibleItems],
  );

  const handlePickRandom = () => {
    if (spinPool.length < 2 || isSpinning) return;
    const chosen = pickRandomQueueItem(
      spinPool,
      pickedId ?? undefined,
      (item) => item.row.id,
    );
    if (!chosen) return;

    stopSpin();
    setExpandedId(null);

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setPickedId(chosen.row.id);
      playCozyChime();
      return;
    }

    const targetIdx = REEL_LENGTH - 2;
    const strip: DecryptedQueueItem[] = [];
    let prevId: string | undefined;

    for (let i = 0; i < targetIdx; i++) {
      let nextItem: DecryptedQueueItem;
      if (i === targetIdx - 1) {
        const candidates =
          spinPool.length >= 3
            ? spinPool.filter((item) => item.row.id !== prevId && item.row.id !== chosen.row.id)
            : spinPool.filter((item) => item.row.id !== chosen.row.id);
        nextItem = candidates[Math.floor(Math.random() * candidates.length)] ?? spinPool[0];
      } else {
        nextItem =
          pickRandomQueueItem(spinPool, prevId, (item) => item.row.id) ??
          spinPool[i % spinPool.length];
      }
      strip.push(nextItem);
      prevId = nextItem.row.id;
    }

    strip.push(chosen);
    const trailing =
      pickRandomQueueItem(spinPool, chosen.row.id, (item) => item.row.id) ?? spinPool[0];
    strip.push(trailing);

    pendingChosenRef.current = chosen.row.id;
    reelY.set(0);
    setPickedId(null);
    setReelStrip(strip);
    setIsSpinning(true);
  };

  const renderQueueRow = (item: DecryptedQueueItem) => {
    const isExpanded = expandedId === item.row.id;
    const isPicked = pickedId === item.row.id;
    const avg = getAverageRating(item.payload.ratings);
    const myRating = item.payload.ratings?.[profile.id] ?? 0;
    const partnerRating = partner ? item.payload.ratings?.[partner.id] ?? 0 : 0;
    const mediaMeta = getMediaOption(item.row.media_type);
    const confirmingDelete = confirmDeleteId === item.row.id;

    const metaParts = [
      item.payload.platform || mediaMeta.label,
      item.payload.progress || '',
      authorName(item.row.created_by),
    ].filter(Boolean);

    return (
      <div
        key={item.row.id}
        className={`queue-item ${isExpanded ? 'expanded' : ''} ${isPicked ? 'picked' : ''}`}
      >
        <button
          type="button"
          className="queue-row"
          aria-expanded={isExpanded}
          onClick={() => setExpandedId(isExpanded ? null : item.row.id)}
        >
          <span className={`queue-icon ${item.row.media_type}`} aria-hidden="true">
            <MediaGlyph type={item.row.media_type} />
          </span>

          <span className="queue-row-body">
            <span className="queue-row-title">{item.payload.title}</span>
            <span className="queue-row-meta">{metaParts.join(' · ')}</span>
            {!isExpanded && item.payload.note && (
              <span className="queue-row-note">{item.payload.note}</span>
            )}
          </span>

          <span className="queue-row-right">
            {item.row.status === 'in_progress' && (
              <span className="queue-status-pill live">Now</span>
            )}
            {item.row.status === 'done' && avg !== null && (
              <span className="queue-status-pill rating">
                <Star size={11} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
                <span>{avg}</span>
              </span>
            )}
            <ChevronDown
              size={16}
              strokeWidth={2.1}
              className={`queue-chev ${isExpanded ? 'open' : ''}`}
              aria-hidden="true"
            />
          </span>
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              className="queue-detail"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              style={{ overflow: 'hidden' }}
            >
              <div className="queue-detail-inner">
                {item.payload.note && <p className="queue-detail-note">{item.payload.note}</p>}

                {item.payload.link && (
                  <a
                    href={item.payload.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="queue-link-pill"
                  >
                    <ExternalLink size={13} strokeWidth={2.3} aria-hidden="true" />
                    <span>Open on {item.payload.platform || 'Link'}</span>
                  </a>
                )}

                <div className="queue-status-row" role="group" aria-label="Change status">
                  {(['queued', 'in_progress', 'done'] as const).map((statusOption) => {
                    const active = item.row.status === statusOption;
                    const label =
                      statusOption === 'queued'
                        ? 'Up Next'
                        : statusOption === 'in_progress'
                          ? 'In Progress'
                          : 'Done';
                    return (
                      <button
                        key={statusOption}
                        type="button"
                        className={`map-action-pill queue-action-pill ${active ? 'sage' : ''}`}
                        disabled={busyId === item.row.id}
                        onClick={() => void handleSetStatus(item, statusOption)}
                      >
                        {statusOption === 'done' && active && (
                          <Check size={12} strokeWidth={2.6} aria-hidden="true" />
                        )}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="queue-rating-row">
                  <div className="queue-stars" role="group" aria-label="Your rating">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={`queue-star-btn ${star <= myRating ? 'filled' : ''}`}
                        aria-label={`Rate ${star} of 5`}
                        disabled={busyId === item.row.id}
                        onClick={() => void handleRate(item, star)}
                      >
                        <Star
                          size={16}
                          fill={star <= myRating ? 'currentColor' : 'none'}
                          strokeWidth={2.1}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                  {partnerRating > 0 && partner && (
                    <span className="queue-partner-rating">
                      {partner.display_name}: {partnerRating}★
                    </span>
                  )}
                </div>

                <div className="map-spotlight-actions">
                  <button
                    type="button"
                    className="map-action-pill queue-action-pill"
                    disabled={busyId === item.row.id}
                    onClick={() => openEditItem(item)}
                  >
                    <Pencil size={12} strokeWidth={2.2} aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  {confirmingDelete ? (
                    <div className="map-spotlight-primary-actions">
                      <button
                        type="button"
                        className="map-action-pill queue-action-pill"
                        disabled={busyId === item.row.id}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="map-action-pill queue-action-pill danger"
                        disabled={busyId === item.row.id}
                        onClick={() => void handleDelete(item.row.id)}
                      >
                        <Trash2 size={12} strokeWidth={2.3} aria-hidden="true" />
                        <span>Confirm</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="map-delete-link queue-action-pill"
                      disabled={busyId === item.row.id}
                      onClick={() => setConfirmDeleteId(item.row.id)}
                    >
                      <Trash2 size={13} strokeWidth={2.1} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const inProgressItems =
    tab === 'queue' ? visibleItems.filter((i) => i.row.status === 'in_progress') : [];
  const queuedOnlyItems =
    tab === 'queue' ? visibleItems.filter((i) => i.row.status === 'queued') : [];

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
            <h2 className="card-title">Watch &amp; Listen Queue</h2>
            <p className="card-desc">
              {inProgressCount} active · {queuedCount} up next · {doneCount} done
            </p>
          </div>
          <button
            type="button"
            className="record-pill-btn compact-pill queue-add-btn"
            onClick={openNewItem}
          >
            <Plus size={14} strokeWidth={2.5} aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        <div className="memories-filter-pills" role="group" aria-label="Queue status filter">
          {(
            [
              { value: 'queue', label: `Queue (${queueTotalCount})` },
              { value: 'done', label: `Done (${doneCount})` },
              { value: 'all', label: `All (${rows.length})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`memories-chip ${tab === opt.value ? 'active' : ''}`}
              onClick={() => {
                setTab(opt.value);
                if (opt.value === 'done') {
                  stopSpin();
                  pendingChosenRef.current = null;
                  setIsSpinning(false);
                  setReelStrip([]);
                  setPickedId(null);
                }
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="queue-media-strip" role="group" aria-label="Media type filter">
          <button
            type="button"
            className={`map-sort-pill ${mediaFilter === 'all' ? 'active' : ''}`}
            onClick={() => setMediaFilter('all')}
          >
            All
          </button>
          {WATCH_MEDIA_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`map-sort-pill ${mediaFilter === opt.id ? 'active' : ''}`}
              onClick={() => setMediaFilter(opt.id)}
            >
              <MediaGlyph type={opt.id} size={12} />
              <span>{opt.plural}</span>
            </button>
          ))}
        </div>

        {tab !== 'done' && !pickedItem && !isSpinning && (
          <div className="queue-spin-row">
            <button
              type="button"
              className={`map-action-pill queue-action-pill queue-spin-btn ${spinPool.length >= 2 ? 'ready' : ''}`}
              disabled={spinPool.length < 2 || isSpinning}
              onClick={handlePickRandom}
            >
              <Shuffle size={13} strokeWidth={2.3} aria-hidden="true" />
              <span>Pick for us</span>
            </button>
            {spinPool.length < 2 && (
              <span className="helper-text">Add 2+ queued items to spin</span>
            )}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {isSpinning && reelStrip.length >= 3 && tab !== 'done' && (
            <motion.div
              key="queue-reel"
              className="queue-reel-card"
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              aria-live="polite"
            >
              <span className="queue-reel-label">
                <Shuffle size={11} strokeWidth={2.4} aria-hidden="true" />
                <span>Spinning Tonight&apos;s Pick...</span>
              </span>
              <div className="queue-reel-window">
                <div className="queue-reel-focus" aria-hidden="true" />
                <div className="queue-reel-viewport">
                  <motion.div className="queue-reel-strip" style={{ y: reelY }}>
                    {reelStrip.map((item, idx) => (
                      <div key={`${item.row.id}-${idx}`} className="queue-reel-row">
                        <MediaGlyph type={item.row.media_type} size={15} />
                        <span>{item.payload.title}</span>
                      </div>
                    ))}
                  </motion.div>
                </div>
              </div>
            </motion.div>
          )}
          {!isSpinning && pickedItem && tab !== 'done' && (() => {
            const mediaMeta = getMediaOption(pickedItem.row.media_type);
            const spunByLabel = pickedMeta?.by ? `Spun by ${authorName(pickedMeta.by)}` : '';
            const metaParts = [
              spunByLabel,
              pickedItem.payload.platform || mediaMeta.label,
              pickedItem.payload.progress || '',
              `Added by ${authorName(pickedItem.row.created_by)}`,
            ].filter(Boolean);

            return (
              <motion.div
                key={pickedItem.row.id}
                className="queue-spotlight"
                initial={{ opacity: 0, y: 14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              >
                <div className="map-spotlight-head">
                  <div className="map-spotlight-badges">
                    <span className="map-kind-pill dream">
                      <Shuffle size={11} strokeWidth={2.4} aria-hidden="true" />
                      <span>Tonight&apos;s Pick</span>
                    </span>
                    <span className={`queue-spotlight-type ${pickedItem.row.media_type}`}>
                      <MediaGlyph type={pickedItem.row.media_type} size={11} />
                      <span>{mediaMeta.label}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    className="map-spotlight-close"
                    aria-label="Dismiss pick"
                    onClick={() => setPickedId(null)}
                  >
                    <X size={18} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </div>

                <div className="map-spotlight-title-block">
                  <h3 className="map-spotlight-title">{pickedItem.payload.title}</h3>
                  <div className="map-spotlight-location">{metaParts.join(' · ')}</div>
                </div>

                {/* Note / Description appears first right below the title */}
                {pickedItem.payload.note ? (
                  <p className="queue-spotlight-note">{pickedItem.payload.note}</p>
                ) : (
                  <button
                    type="button"
                    className="map-spotlight-note-empty"
                    onClick={() => openEditItem(pickedItem)}
                  >
                    Add a note about this pick...
                  </button>
                )}

                {pickedItem.payload.link && (
                  <a
                    href={pickedItem.payload.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="queue-link-pill"
                  >
                    <ExternalLink size={13} strokeWidth={2.3} aria-hidden="true" />
                    <span>Open on {pickedItem.payload.platform || 'Link'}</span>
                  </a>
                )}

                <div className="map-spotlight-actions">
                  <div className="map-spotlight-primary-actions">
                    {pickedItem.row.status === 'queued' ? (
                      <button
                        type="button"
                        className="map-action-pill sage"
                        disabled={busyId === pickedItem.row.id}
                        onClick={() => void handleSetStatus(pickedItem, 'in_progress')}
                      >
                        <Play size={12} fill="currentColor" aria-hidden="true" />
                        <span>Start {mediaMeta.verb === 'Listen' ? 'Listening' : 'Watching'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="map-action-pill sage"
                        disabled={busyId === pickedItem.row.id}
                        onClick={() => void handleSetStatus(pickedItem, 'done')}
                      >
                        <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                        <span>Mark Done</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="map-action-pill queue-spin-btn ready"
                      disabled={spinPool.length < 2 || isSpinning}
                      onClick={handlePickRandom}
                    >
                      <Shuffle size={12} strokeWidth={2.3} aria-hidden="true" />
                      <span>Spin Again</span>
                    </button>

                    <button
                      type="button"
                      className="map-action-pill"
                      disabled={busyId === pickedItem.row.id}
                      onClick={() => openEditItem(pickedItem)}
                    >
                      <Pencil size={12} strokeWidth={2.2} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })()}
        </AnimatePresence>

        {loading ? (
          <div className="queue-list" aria-busy="true" aria-label="Loading queue">
            <div className="queue-skel-row" />
            <div className="queue-skel-row" />
            <div className="queue-skel-row" />
          </div>
        ) : visibleItems.length === 0 ? (
          <p className="helper-text" style={{ textAlign: 'center', padding: '14px 6px' }}>
            {tab === 'done'
              ? 'Nothing finished yet — mark something Done once you watch or listen together!'
              : 'Nothing queued here yet — tap + Add to save a movie, show, song, or podcast.'}
          </p>
        ) : tab === 'queue' && inProgressItems.length > 0 && queuedOnlyItems.length > 0 ? (
          <div className="queue-sections">
            <div className="queue-section">
              <div className="queue-section-label">In Progress · {inProgressItems.length}</div>
              <div className="queue-list">{inProgressItems.map(renderQueueRow)}</div>
            </div>
            <div className="queue-section">
              <div className="queue-section-label">Up Next · {queuedOnlyItems.length}</div>
              <div className="queue-list">{queuedOnlyItems.map(renderQueueRow)}</div>
            </div>
          </div>
        ) : (
          <div className="queue-list">{visibleItems.map(renderQueueRow)}</div>
        )}
      </section>

      <AnimatePresence>
      {sheetOpen && (
        <IosSheet
          ariaLabel={editingRow ? 'Edit queue item' : 'Add to watch & listen queue'}
          onClose={() => setSheetOpen(false)}
          header={
            <ModalHeader
              title={editingRow ? 'Edit Item' : 'Add to Queue'}
              subtitle="Private & synced"
              leftLabel="Cancel"
              leftIcon="close"
              onLeftClick={() => setSheetOpen(false)}
            />
          }
        >
          {sheetError && (
            <div className="notice notice-danger" role="alert">
              {sheetError}
            </div>
          )}

          <section className="card">
            <div className="queue-media-strip" role="group" aria-label="Media type">
              {WATCH_MEDIA_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`map-sort-pill ${draftType === opt.id ? 'active' : ''}`}
                  onClick={() => setDraftType(opt.id)}
                >
                  <MediaGlyph type={opt.id} size={12} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            <label className="field-label">
              Title
              <input
                type="text"
                className="text-input-plain"
                placeholder={
                  draftType === 'music'
                    ? 'e.g. Luv(sic) Hexalogy'
                    : draftType === 'podcast'
                      ? 'e.g. Reply All ep. 158'
                      : 'e.g. Past Lives'
                }
                maxLength={100}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
            </label>

            <div className="field-label">
              Status
              <GlidingTabs
                layoutId="queue-draft-status"
                ariaLabel="Initial status"
                columns={3}
                value={draftStatus}
                onChange={setDraftStatus}
                options={[
                  { value: 'queued', label: 'Up Next' },
                  { value: 'in_progress', label: 'In Progress' },
                  { value: 'done', label: 'Done' },
                ]}
              />
            </div>

            <label className="field-label">
              Link (optional, auto-detects app)
              <input
                type="url"
                inputMode="url"
                className="text-input-plain"
                placeholder="https://open.spotify.com/..."
                maxLength={300}
                value={draftLink}
                onChange={(e) => setDraftLink(e.target.value)}
                onBlur={() => {
                  if (!draftPlatform.trim()) {
                    const detected = detectPlatformFromUrl(draftLink);
                    if (detected) setDraftPlatform(detected);
                  }
                }}
              />
            </label>

            <div className="field-label">
              Where to {getMediaOption(draftType).verb.toLowerCase()} (optional)
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. Netflix, Spotify, YouTube"
                maxLength={32}
                value={draftPlatform}
                onChange={(e) => setDraftPlatform(e.target.value)}
              />
              <div className="queue-platform-strip">
                {WATCH_PLATFORM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`queue-preset-chip ${draftPlatform === preset ? 'active' : ''}`}
                    onClick={() => setDraftPlatform(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <label className="field-label">
              Episode or progress (optional)
              <input
                type="text"
                className="text-input-plain"
                placeholder="e.g. S1 E3 or 42:10"
                maxLength={32}
                value={draftProgress}
                onChange={(e) => setDraftProgress(e.target.value)}
              />
            </label>

            <label className="field-label">
              Note (optional)
              <textarea
                className="text-input-plain"
                rows={2}
                maxLength={240}
                placeholder="Save for our next FaceTime movie night..."
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
              />
            </label>

            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? 'Saving...' : editingRow ? 'Update Item' : 'Save to Queue'}
            </button>
          </section>
        </IosSheet>
      )}
      </AnimatePresence>
    </>
  );
}
