import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Film,
  Heart,
  Lock,
  MessageCircle,
  Mic,
  Moon,
  Play,
  Plus,
  RotateCcw,
  SmilePlus,
  Sparkles,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { loadDecryptedMediaBlob } from '../lib/clipsApi';
import { playCozyPop } from '../lib/cozyAudio';
import { readOfflineCache } from '../lib/offlineCache';
import { getPlushieOutfit } from '../lib/petLogic';
import {
  PLUSHIE_STICKER_REACTIONS,
  classifyTextReaction,
  type PlushieStickerReaction,
} from '../lib/reactions';
import type { ClipRow, PetStateRow } from '../lib/supabase';
import { isHourInWakingWindow } from '../lib/promptSchedule';
import {
  formatHourInTimezone,
  formatSyncedHourBadge,
  type SyncedMomentSlot,
} from '../lib/timeline';
import type { DecryptedReaction } from './ClipViewerModal';
import { PlushieArt } from './PlushieArt';
import { PlushieCameo } from './PlushieCameo';

const CORE_QUICK_EMOJIS = ['❤️', '🥹', '😂', '🔥'];

interface MomentDeckProps {
  coupleId: string;
  slots: SyncedMomentSlot<ClipRow>[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  myName: string;
  partnerName: string;
  myTz: string;
  partnerTz?: string | null;
  myWakeHour?: number;
  mySleepHour?: number;
  partnerWakeHour?: number;
  partnerSleepHour?: number;
  dateLabel: string;
  isToday: boolean;
  onPrevDay: () => void;
  onNextDay: () => void;
  onOpenCalendar: () => void;
  hasCurrentClip: boolean;
  loading?: boolean;
  currentUtcBucket: number;
  captions: Record<string, string>;
  reactions: Record<string, DecryptedReaction[]>;
  aesKey: CryptoKey;
  paused: boolean;
  totalClipsCount: number;
  onOpenClip: (clip: ClipRow, initialPanel?: 'none' | 'reactions' | 'reply') => void;
  onQuickReact: (clip: ClipRow, payload: string) => Promise<void> | void;
  onRecordCurrentHour: () => void;
  onPlayDayVlog: () => void;
  onOpenKeepsakeReel?: () => void;
}

interface BurstHeart {
  id: number;
  clipId: string;
  dx: number;
}

function formatRecordedTime(iso: string, timeZone: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return new Date(iso).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}

export function MomentDeck({
  coupleId,
  slots,
  activeIndex,
  onChangeIndex,
  myName,
  partnerName,
  myTz,
  partnerTz,
  myWakeHour = 8,
  mySleepHour = 22,
  partnerWakeHour = 8,
  partnerSleepHour = 22,
  dateLabel,
  isToday,
  onPrevDay,
  onNextDay,
  onOpenCalendar,
  hasCurrentClip,
  loading = false,
  currentUtcBucket,
  captions,
  reactions,
  aesKey,
  paused,
  totalClipsCount,
  onOpenClip,
  onQuickReact,
  onRecordCurrentHour,
  onPlayDayVlog,
  onOpenKeepsakeReel,
}: MomentDeckProps) {
  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, slots.length - 1)));
  const activeSlot = slots[safeIndex] ?? null;

  const prevIndexRef = useRef(safeIndex);
  const directionRef = useRef(1);
  if (safeIndex !== prevIndexRef.current) {
    directionRef.current = safeIndex > prevIndexRef.current ? 1 : -1;
    prevIndexRef.current = safeIndex;
  }

  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const loadingIdsRef = useRef<Set<string>>(new Set());
  const partnerVideoRef = useRef<HTMLVideoElement | null>(null);
  const myVideoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchMovedRef = useRef(false);
  const suppressOpenUntilRef = useRef(0);
  const wasPausedRef = useRef(paused);

  const [clipUrls, setClipUrls] = useState<Record<string, string>>({});
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [retryTick, setRetryTick] = useState(0);
  const [unmutedClipId, setUnmutedClipId] = useState<string | null>(null);
  const [reactMenuClipId, setReactMenuClipId] = useState<string | null>(null);
  const [showStickersInMenu, setShowStickersInMenu] = useState(false);
  const [burstHearts, setBurstHearts] = useState<BurstHeart[]>([]);
  const petCache = readOfflineCache<PetStateRow>(`pet_state:${coupleId}`);
  const stickerOutfit = (id: PlushieStickerReaction['plushieId']) =>
    petCache ? getPlushieOutfit(petCache, id) : 'none';

  // Revoke all object URLs on unmount or when key changes
  useEffect(() => {
    const cache = urlCacheRef.current;
    return () => {
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
      loadingIdsRef.current.clear();
    };
  }, [aesKey]);

  // Reset sound & quick-react popover whenever changing hour or opening a modal
  useEffect(() => {
    setUnmutedClipId(null);
    setReactMenuClipId(null);
    setShowStickersInMenu(false);
  }, [safeIndex, paused]);

  // Guard against iOS synthetic click-through after modal close, tab switch, or hour change
  useEffect(() => {
    if (wasPausedRef.current && !paused) {
      suppressOpenUntilRef.current = Date.now() + 420;
    }
    wasPausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    suppressOpenUntilRef.current = Math.max(suppressOpenUntilRef.current, Date.now() + 360);
  }, [safeIndex]);

  // Pause/play underlying looping videos cleanly when modals open/close or tab hidden
  useEffect(() => {
    const videos = [partnerVideoRef.current, myVideoRef.current];
    for (const v of videos) {
      if (!v) continue;
      if (paused) {
        v.pause();
      } else {
        const playPromise = v.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      }
    }
  }, [paused, safeIndex, clipUrls]);

  // Load current slot's decrypted videos & pre-decrypt adjacent slots
  useEffect(() => {
    if (!activeSlot) return;
    let active = true;

    const loadOne = async (clip: ClipRow) => {
      if (urlCacheRef.current.has(clip.id)) {
        const existingUrl = urlCacheRef.current.get(clip.id)!;
        if (active) {
          setClipUrls((prev) =>
            prev[clip.id] === existingUrl ? prev : { ...prev, [clip.id]: existingUrl },
          );
        }
        return;
      }
      if (loadingIdsRef.current.has(clip.id)) return;
      loadingIdsRef.current.add(clip.id);

      try {
        const { blob } = await loadDecryptedMediaBlob({
          storagePath: clip.storage_path,
          iv: clip.media_iv,
          mimeType: clip.mime_type || 'video/mp4',
          aesKey,
        });
        const url = URL.createObjectURL(blob);
        urlCacheRef.current.set(clip.id, url);
        if (active) {
          setClipUrls((prev) => ({ ...prev, [clip.id]: url }));
          setFailedIds((prev) => {
            if (!prev[clip.id]) return prev;
            const next = { ...prev };
            delete next[clip.id];
            return next;
          });
        }
      } catch {
        if (active) {
          setFailedIds((prev) => ({ ...prev, [clip.id]: true }));
        }
      } finally {
        loadingIdsRef.current.delete(clip.id);
      }
    };

    const currentClips = [activeSlot.partner, activeSlot.mine].filter((c): c is ClipRow =>
      Boolean(c),
    );
    for (const clip of currentClips) {
      void loadOne(clip);
    }

    // Warm neighbor slots without creating extra object URLs
    const neighborSlots = [slots[safeIndex + 1], slots[safeIndex - 1]].filter(Boolean);
    for (const slot of neighborSlots) {
      for (const clip of [slot.partner, slot.mine]) {
        if (!clip || urlCacheRef.current.has(clip.id)) continue;
        void loadDecryptedMediaBlob({
          storagePath: clip.storage_path,
          iv: clip.media_iv,
          mimeType: clip.mime_type || 'video/mp4',
          aesKey,
        }).catch(() => {});
      }
    }

    return () => {
      active = false;
    };
  }, [activeSlot, safeIndex, slots, aesKey, retryTick]);

  const syncedBadge = useMemo(() => {
    if (!activeSlot) return null;
    return formatSyncedHourBadge(activeSlot.utcHourBucket, myTz, partnerTz);
  }, [activeSlot, myTz, partnerTz]);

  const spawnHearts = (clipId: string) => {
    const baseId = Date.now();
    const spawned: BurstHeart[] = [
      { id: baseId, clipId, dx: 0 },
      { id: baseId + 1, clipId, dx: -18 },
      { id: baseId + 2, clipId, dx: 18 },
    ];
    setBurstHearts((curr) => [...curr, ...spawned]);
    window.setTimeout(() => {
      setBurstHearts((curr) => curr.filter((h) => h.id < baseId || h.id > baseId + 2));
    }, 820);
  };

  const canGoPrev = safeIndex > 0;
  const canGoNext = safeIndex < slots.length - 1;
  const isViewingCurrentHour = Boolean(
    isToday && activeSlot && activeSlot.utcHourBucket === currentUtcBucket,
  );
  const showHeaderRecordPill = isToday && !hasCurrentClip && !isViewingCurrentHour;

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    touchMovedRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) {
      touchMovedRef.current = true;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      suppressOpenUntilRef.current = Date.now() + 360;
      if (dx < 0 && canGoNext) onChangeIndex(safeIndex + 1);
      else if (dx > 0 && canGoPrev) onChangeIndex(safeIndex - 1);
    }
  };

  const handleRetryClip = (clipId: string) => {
    setFailedIds((prev) => {
      const next = { ...prev };
      delete next[clipId];
      return next;
    });
    setRetryTick((t) => t + 1);
  };

  const renderHeader = () => (
    <div className="moment-date-bar">
      <div className="moment-date-nav">
        <button
          type="button"
          className="date-arrow"
          aria-label="Previous day"
          onClick={onPrevDay}
        >
          <ChevronLeft size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="date-label-btn"
          aria-label="Open calendar to switch date"
          onClick={onOpenCalendar}
        >
          <CalendarDays size={13} strokeWidth={2.1} aria-hidden="true" />
          <span className="date-label-text">{dateLabel}</span>
        </button>

        <button
          type="button"
          className="date-arrow"
          aria-label="Next day"
          disabled={isToday}
          onClick={onNextDay}
        >
          <ChevronRight size={19} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>

      <div className="moment-date-actions">
        {showHeaderRecordPill && (
          <button
            type="button"
            className="record-pill-btn compact-pill"
            onClick={onRecordCurrentHour}
          >
            <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
            <span>Record</span>
          </button>
        )}

        {onOpenKeepsakeReel && (
          <button
            type="button"
            className="moment-play-all moment-reel-btn"
            aria-label="Make keepsake reel"
            onClick={onOpenKeepsakeReel}
          >
            <Film size={13} strokeWidth={2.2} aria-hidden="true" />
            {!showHeaderRecordPill && <span>Reel</span>}
          </button>
        )}

        {totalClipsCount > 0 && (
          <button
            type="button"
            className="moment-play-all"
            onClick={onPlayDayVlog}
          >
            <Play size={12} fill="currentColor" strokeWidth={2} aria-hidden="true" />
            <span>Play All</span>
          </button>
        )}
      </div>
    </div>
  );

  const renderPolaroid = (
    clip: ClipRow | undefined,
    isMine: boolean,
    videoRef: React.RefObject<HTMLVideoElement | null>,
  ) => {
    const ownerName = isMine ? myName : partnerName;
    const ownerTz = isMine ? myTz : partnerTz || myTz;
    const tiltClass = isMine ? 'tilt-right' : 'tilt-left';

    if (!clip) {
      if (isMine && isToday && activeSlot?.utcHourBucket === currentUtcBucket) {
        return (
          <div className={`moment-polaroid is-record ${tiltClass}`}>
            <button
              type="button"
              className="moment-polaroid-record-btn"
              onClick={onRecordCurrentHour}
            >
              <span className="moment-record-medallion" aria-hidden="true">
                <Plus size={22} strokeWidth={2.3} />
              </span>
              <span className="moment-record-title">Record 2–4s</span>
              <span className="moment-record-sub">Add your hour</span>
            </button>
            <div className="moment-polaroid-chin">
              <span className="moment-chin-owner">{myName}</span>
              <span className="moment-chin-hand">right now</span>
            </div>
          </div>
        );
      }

      const slotUtcMs = (activeSlot?.utcHourBucket ?? currentUtcBucket) * 3_600_000;
      const ownerClock = formatHourInTimezone(slotUtcMs, ownerTz);
      const ownerWake = isMine ? myWakeHour : partnerWakeHour;
      const ownerSleep = isMine ? mySleepHour : partnerSleepHour;
      const isOwnerQuiet = !isHourInWakingWindow(ownerClock.localHour, ownerWake, ownerSleep);
      const ownerTimeShort = ownerClock.tzShort
        ? `${ownerClock.hourLabel} ${ownerClock.tzShort}`
        : ownerClock.hourLabel;
      const isLiveHour = Boolean(isToday && activeSlot?.utcHourBucket === currentUtcBucket);
      const emptyLabel = isOwnerQuiet
        ? `asleep · ${ownerTimeShort}`
        : isLiveHour
          ? `waiting · ${ownerTimeShort}`
          : `no clip · ${ownerTimeShort}`;

      return (
        <div className={`moment-polaroid is-empty ${isMine ? 'mine' : 'partner'} ${tiltClass}`}>
          <div className="moment-polaroid-empty-window">
            <div className="moment-empty-cameo">
              <PlushieCameo
                coupleId={coupleId}
                context="today_empty"
                partnerName={ownerName}
                size={54}
                sleepingOverride={isOwnerQuiet}
              />
            </div>
            <span className="moment-empty-sub">{emptyLabel}</span>
          </div>
          <div className="moment-polaroid-chin">
            <span className="moment-chin-owner">{ownerName}</span>
          </div>
        </div>
      );
    }

    const url = clipUrls[clip.id];
    const failed = Boolean(failedIds[clip.id]);
    const caption = captions[clip.id];
    const clipReactions = reactions[clip.id] ?? [];
    const badgeItems: Array<{
      id: string;
      emoji?: string;
      sticker?: PlushieStickerReaction;
    }> = [];
    let replyCount = 0;
    let voiceCount = 0;

    for (const r of clipReactions) {
      if (r.row.kind === 'voice') {
        voiceCount += 1;
        continue;
      }
      const classified = classifyTextReaction(r.emoji);
      if (classified.kind === 'reply') replyCount += 1;
      else if (classified.kind === 'sticker') badgeItems.push({ id: r.row.id, sticker: classified.sticker });
      else badgeItems.push({ id: r.row.id, emoji: classified.emoji || undefined });
    }

    const totalReactionsCount = badgeItems.length + replyCount + voiceCount;
    const isUnmuted = unmutedClipId === clip.id && !paused;
    const isReactOpen = reactMenuClipId === clip.id;
    const timeLabel = formatRecordedTime(clip.recorded_at, ownerTz);
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    const paneHearts = burstHearts.filter((h) => h.clipId === clip.id);

    return (
      <article className={`moment-polaroid has-video ${isMine ? 'mine' : 'partner'} ${tiltClass}`}>
        <div className="moment-polaroid-media">
          {url ? (
            <video
              ref={videoRef}
              className="moment-video"
              src={url}
              playsInline
              autoPlay={!paused}
              loop
              muted={!isUnmuted}
            />
          ) : failed ? (
            <div className="moment-pane-status">
              <WifiOff size={18} strokeWidth={1.9} aria-hidden="true" />
              <span>{offline ? 'Not cached' : 'Could not load'}</span>
              {!offline && (
                <button
                  type="button"
                  className="moment-retry-btn"
                  onClick={() => handleRetryClip(clip.id)}
                >
                  <RotateCcw size={12} strokeWidth={2.2} aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          ) : (
            <div className="moment-pane-skeleton" aria-label="Loading clip" />
          )}

          {/* Sibling full-bleed open button — avoids invalid nested buttons inside role="button" */}
          {url && (
            <button
              type="button"
              className="moment-pane-open-btn"
              aria-label={`Open ${ownerName}'s clip from ${timeLabel}`}
              onClick={() => {
                if (Date.now() < suppressOpenUntilRef.current || touchMovedRef.current) {
                  touchMovedRef.current = false;
                  return;
                }
                if (reactMenuClipId !== null) {
                  setReactMenuClipId(null);
                  setShowStickersInMenu(false);
                  return;
                }
                onOpenClip(clip, 'none');
              }}
            />
          )}

          <div className="moment-pane-top">
            <span className="moment-pane-pill">{timeLabel}</span>
            {url && (
              <button
                type="button"
                className="moment-sound-btn"
                aria-label={isUnmuted ? 'Mute clip' : 'Unmute clip'}
                onClick={() => setUnmutedClipId((curr) => (curr === clip.id ? null : clip.id))}
              >
                {isUnmuted ? (
                  <Volume2 size={15} strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <VolumeX size={15} strokeWidth={2.2} aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          <AnimatePresence>
            {paneHearts.map((h) => (
              <motion.span
                key={h.id}
                className="clip-heart-burst"
                style={{ left: '50%', top: '46%' }}
                initial={{ opacity: 1, scale: 0.4, x: '-50%', y: '-50%' }}
                animate={{
                  opacity: 0,
                  scale: 1.25,
                  x: `calc(-50% + ${h.dx}px)`,
                  y: 'calc(-50% - 68px)',
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
                aria-hidden="true"
              >
                <Heart size={32} fill="currentColor" strokeWidth={1.5} />
              </motion.span>
            ))}
          </AnimatePresence>

          <AnimatePresence>
            {isReactOpen && (
              <motion.div
                className="moment-quick-popover polaroid-popover"
                role="group"
                aria-label="Quick reactions"
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.95 }}
                transition={{ duration: 0.14 }}
              >
                {!showStickersInMenu ? (
                  <div className="moment-quick-emojis">
                    {CORE_QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="moment-quick-emoji"
                        aria-label={`React with ${emoji}`}
                        onClick={() => {
                          playCozyPop();
                          setReactMenuClipId(null);
                          spawnHearts(clip.id);
                          void onQuickReact(clip, emoji);
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="moment-quick-stickers">
                    {PLUSHIE_STICKER_REACTIONS.map((sticker) => (
                      <button
                        key={sticker.token}
                        type="button"
                        className="moment-quick-sticker"
                        aria-label={`${sticker.label} sticker`}
                        onClick={() => {
                          playCozyPop();
                          setReactMenuClipId(null);
                          setShowStickersInMenu(false);
                          spawnHearts(clip.id);
                          void onQuickReact(clip, sticker.token);
                        }}
                      >
                        <PlushieArt id={sticker.plushieId} size={22} outfitId={stickerOutfit(sticker.plushieId)} />
                      </button>
                    ))}
                  </div>
                )}
                <div className="moment-quick-footer">
                  <button
                    type="button"
                    className="moment-quick-toggle"
                    onClick={() => setShowStickersInMenu((v) => !v)}
                  >
                    <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
                    <span>{showStickersInMenu ? 'Emoji' : 'Stickers'}</span>
                  </button>
                  <button
                    type="button"
                    className="moment-quick-reply"
                    onClick={() => {
                      setReactMenuClipId(null);
                      setShowStickersInMenu(false);
                      onOpenClip(clip, 'reply');
                    }}
                  >
                    <MessageCircle size={12} strokeWidth={2.2} aria-hidden="true" />
                    <span>Reply</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="moment-polaroid-chin">
          <div className="moment-chin-top">
            <span className="moment-chin-owner">{ownerName}</span>

            <div className="moment-chin-actions">
              {totalReactionsCount > 0 && (
                <button
                  type="button"
                  className="moment-chin-badge"
                  aria-label="View reactions and replies"
                  onClick={() => {
                    setReactMenuClipId(null);
                    onOpenClip(clip, 'reactions');
                  }}
                >
                  {badgeItems.slice(0, 2).map((item) =>
                    item.sticker ? (
                      <PlushieArt key={item.id} id={item.sticker.plushieId} size={14} outfitId={stickerOutfit(item.sticker.plushieId)} />
                    ) : (
                      <span key={item.id}>{item.emoji ?? <Lock size={10} aria-hidden="true" />}</span>
                    ),
                  )}
                  {(replyCount > 0 || voiceCount > 0) && (
                    <span className="inline-icon" style={{ gap: 2 }}>
                      {replyCount > 0 ? (
                        <MessageCircle size={10} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <Mic size={10} strokeWidth={2.2} aria-hidden="true" />
                      )}
                      {replyCount + voiceCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                className={`moment-chin-react ${isReactOpen ? 'active' : ''}`}
                aria-label={isReactOpen ? 'Close reactions' : `React to ${ownerName}'s clip`}
                aria-expanded={isReactOpen}
                onClick={() => {
                  setShowStickersInMenu(false);
                  setReactMenuClipId((curr) => (curr === clip.id ? null : clip.id));
                }}
              >
                <SmilePlus size={15} strokeWidth={2.1} aria-hidden="true" />
              </button>
            </div>
          </div>

          {caption ? (
            <p className="moment-chin-caption">{caption}</p>
          ) : (
            <span className="moment-chin-hand">
              {totalReactionsCount === 0 ? 'tap to watch' : 'sweet moment'}
            </span>
          )}
        </div>
      </article>
    );
  };

  const dir = directionRef.current;

  return (
    <section className="moment-deck polaroid-deck" aria-label="Hourly moments">
      {renderHeader()}

      {loading ? (
        <div className="moment-polaroid-spread" aria-busy="true" aria-label="Loading moments">
          <div className="moment-polaroid is-skeleton tilt-left">
            <div className="moment-pane-skeleton" />
            <div className="moment-chin-skeleton" />
          </div>
          <div className="moment-polaroid is-skeleton tilt-right">
            <div className="moment-pane-skeleton" />
            <div className="moment-chin-skeleton" />
          </div>
        </div>
      ) : !activeSlot ? (
        <div className="moment-empty-day">
          <Moon size={22} strokeWidth={1.8} aria-hidden="true" />
          <div className="moment-empty-title">Quiet day</div>
          <p className="helper-text" style={{ textAlign: 'center' }}>
            No moments tucked into this page yet.
          </p>
        </div>
      ) : (
        <>
          {slots.length > 1 && (
            <div className="moment-progress-row" aria-hidden="true">
              {slots.map((slot, idx) => (
                <span
                  key={slot.utcHourBucket}
                  className={`moment-progress-seg ${
                    idx === safeIndex ? 'active' : idx < safeIndex ? 'past' : ''
                  }`}
                />
              ))}
            </div>
          )}

          <div
            className="moment-spread-viewport"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <AnimatePresence mode="wait" custom={dir}>
              <motion.div
                key={activeSlot.utcHourBucket}
                className="moment-polaroid-spread"
                initial={{ opacity: 0.35, x: dir * 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0.3, x: -dir * 16 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {renderPolaroid(activeSlot.partner, false, partnerVideoRef)}
                {renderPolaroid(activeSlot.mine, true, myVideoRef)}
              </motion.div>
            </AnimatePresence>
          </div>

          {(slots.length > 1 || syncedBadge) && (
            <div className="moment-footer-nav">
              <button
                type="button"
                className="moment-nav-arrow"
                aria-label="Previous hour"
                disabled={!canGoPrev}
                onClick={() => onChangeIndex(safeIndex - 1)}
              >
                <ChevronLeft size={17} strokeWidth={2.2} aria-hidden="true" />
              </button>

              {syncedBadge && (
                <div className="moment-time-badge">
                  <span className="moment-time-primary">{syncedBadge.primary}</span>
                  {syncedBadge.secondary && (
                    <>
                      <span className="moment-time-sep" aria-hidden="true">·</span>
                      <span className="moment-time-secondary">{syncedBadge.secondary}</span>
                    </>
                  )}
                  {slots.length > 1 && (
                    <span className="moment-counter">
                      {safeIndex + 1}/{slots.length}
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                className="moment-nav-arrow"
                aria-label="Next hour"
                disabled={!canGoNext}
                onClick={() => onChangeIndex(safeIndex + 1)}
              >
                <ChevronRight size={17} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
