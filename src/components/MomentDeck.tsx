import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Lock,
  MessageCircle,
  Mic,
  Moon,
  Play,
  Plus,
  SmilePlus,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { loadDecryptedMediaBlob } from '../lib/clipsApi';
import { playCozyPop } from '../lib/cozyAudio';
import {
  PLUSHIE_STICKER_REACTIONS,
  classifyTextReaction,
  type PlushieStickerReaction,
} from '../lib/reactions';
import type { ClipRow } from '../lib/supabase';
import {
  formatSyncedHourBadge,
  type SyncedMomentSlot,
} from '../lib/timeline';
import type { DecryptedReaction } from './ClipViewerModal';
import { PlushieArt } from './PlushieArt';
import { PlushieCameo } from './PlushieCameo';

const QUICK_EMOJIS = ['❤️', '🥹', '😂', '🔥', '🫂', '✨'];

interface MomentDeckProps {
  coupleId: string;
  slots: SyncedMomentSlot<ClipRow>[];
  activeIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  myName: string;
  partnerName: string;
  myTz: string;
  partnerTz?: string | null;
  isToday: boolean;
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
}

interface BurstHeart {
  id: number;
  clipId: string;
  x: number;
  y: number;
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
  isToday,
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
}: MomentDeckProps) {
  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, slots.length - 1)));
  const activeSlot = slots[safeIndex] ?? null;

  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const loadingIdsRef = useRef<Set<string>>(new Set());
  const partnerVideoRef = useRef<HTMLVideoElement | null>(null);
  const myVideoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<{ clipId: string; time: number; x: number; y: number } | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);

  const [clipUrls, setClipUrls] = useState<Record<string, string>>({});
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [unmutedClipId, setUnmutedClipId] = useState<string | null>(null);
  const [reactMenuClipId, setReactMenuClipId] = useState<string | null>(null);
  const [burstHearts, setBurstHearts] = useState<BurstHeart[]>([]);

  const clearSingleTapTimer = () => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  };

  // Revoke all object URLs on unmount or when key changes
  useEffect(() => {
    const cache = urlCacheRef.current;
    return () => {
      clearSingleTapTimer();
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
    clearSingleTapTimer();
  }, [safeIndex, paused]);

  // Pause/play underlying looping videos cleanly when modals open/close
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

    // Warm neighbor slots in memoryBlobCache without creating extra object URLs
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
  }, [activeSlot, safeIndex, slots, aesKey]);

  const syncedBadge = useMemo(() => {
    if (!activeSlot) return null;
    return formatSyncedHourBadge(activeSlot.utcHourBucket, myTz, partnerTz);
  }, [activeSlot, myTz, partnerTz]);

  const spawnHearts = (clipId: string, x: number, y: number) => {
    const baseId = Date.now();
    const spawned: BurstHeart[] = [
      { id: baseId, clipId, x, y, dx: 0 },
      { id: baseId + 1, clipId, x: x - 18, y: y + 8, dx: -16 },
      { id: baseId + 2, clipId, x: x + 18, y: y + 8, dx: 16 },
    ];
    setBurstHearts((curr) => [...curr, ...spawned]);
    window.setTimeout(() => {
      setBurstHearts((curr) => curr.filter((h) => h.id < baseId || h.id > baseId + 2));
    }, 860);
  };

  if (!activeSlot) {
    return (
      <div className="moment-deck">
        <div className="moment-empty-day">
          <Moon size={22} strokeWidth={1.9} aria-hidden="true" />
          <div className="moment-empty-title">Quiet day</div>
          <p className="helper-text" style={{ textAlign: 'center' }}>
            No moments recorded on this day.
          </p>
        </div>
      </div>
    );
  }

  const canGoPrev = safeIndex > 0;
  const canGoNext = safeIndex < slots.length - 1;

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = e.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0 && canGoNext) onChangeIndex(safeIndex + 1);
      else if (dx > 0 && canGoPrev) onChangeIndex(safeIndex - 1);
    }
  };

  const renderEdgeZones = () => {
    if (slots.length <= 1) return null;
    return (
      <>
        {canGoPrev && (
          <button
            type="button"
            className="moment-edge-zone left"
            aria-label="Previous hour"
            onClick={(e) => {
              e.stopPropagation();
              setReactMenuClipId(null);
              onChangeIndex(safeIndex - 1);
            }}
          />
        )}
        {canGoNext && (
          <button
            type="button"
            className="moment-edge-zone right"
            aria-label="Next hour"
            onClick={(e) => {
              e.stopPropagation();
              setReactMenuClipId(null);
              onChangeIndex(safeIndex + 1);
            }}
          />
        )}
      </>
    );
  };

  const handlePaneClick = (clip: ClipRow, e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        '.moment-pane-top, .moment-edge-zone, .moment-pane-scrim, .moment-quick-popover',
      )
    ) {
      return;
    }

    if (reactMenuClipId !== null) {
      setReactMenuClipId(null);
      clearSingleTapTimer();
      lastTapRef.current = null;
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const now = Date.now();
    const prev = lastTapRef.current;

    if (
      prev &&
      prev.clipId === clip.id &&
      now - prev.time < 260 &&
      Math.hypot(relX - prev.x, relY - prev.y) < 64
    ) {
      clearSingleTapTimer();
      lastTapRef.current = null;
      spawnHearts(clip.id, relX, relY);
      playCozyPop();
      void onQuickReact(clip, '❤️');
      return;
    }

    lastTapRef.current = { clipId: clip.id, time: now, x: relX, y: relY };
    clearSingleTapTimer();
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      lastTapRef.current = null;
      onOpenClip(clip, 'none');
    }, 260);
  };

  const renderPane = (
    clip: ClipRow | undefined,
    isMine: boolean,
    videoRef: React.RefObject<HTMLVideoElement | null>,
  ) => {
    const ownerName = isMine ? myName : partnerName;
    const ownerTz = isMine ? myTz : partnerTz || myTz;

    if (!clip) {
      if (isMine && isToday && activeSlot.utcHourBucket === currentUtcBucket) {
        return (
          <div className="moment-pane record-cta-wrap">
            <button
              type="button"
              className="moment-record-btn"
              onClick={onRecordCurrentHour}
            >
              <Plus size={24} strokeWidth={2.2} aria-hidden="true" />
              <span className="moment-record-title">Record 2–4s</span>
              <span className="moment-record-sub">Add your moment for this hour</span>
            </button>
            {renderEdgeZones()}
          </div>
        );
      }

      return (
        <div className="moment-pane empty">
          <div className="moment-empty-cameo" onClick={(e) => e.stopPropagation()}>
            <PlushieCameo
              coupleId={coupleId}
              context="today_empty"
              partnerName={ownerName}
              size={52}
            />
          </div>
          <span className="moment-empty-name">{ownerName}</span>
          <span className="moment-empty-sub">busy or asleep</span>
          {renderEdgeZones()}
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
      if (classified.kind === 'reply') {
        replyCount += 1;
      } else if (classified.kind === 'sticker') {
        badgeItems.push({ id: r.row.id, sticker: classified.sticker });
      } else {
        badgeItems.push({ id: r.row.id, emoji: classified.emoji || undefined });
      }
    }

    const totalReactionsCount = badgeItems.length + replyCount + voiceCount;
    const isUnmuted = unmutedClipId === clip.id && !paused;
    const isReactOpen = reactMenuClipId === clip.id;
    const timeLabel = formatRecordedTime(clip.recorded_at, ownerTz);
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    const paneHearts = burstHearts.filter((h) => h.clipId === clip.id);

    return (
      <div
        className={`moment-pane has-video ${isMine ? 'mine' : 'partner'}`}
        role="button"
        tabIndex={0}
        aria-label={`Open ${ownerName}'s clip from ${timeLabel}`}
        onClick={(e) => handlePaneClick(clip, e)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenClip(clip, 'none');
          }
        }}
      >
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
            <WifiOff size={18} strokeWidth={2} aria-hidden="true" />
            <span>{offline ? 'Not cached offline' : 'Could not load video'}</span>
          </div>
        ) : (
          <div className="moment-pane-status">
            <span>Loading clip...</span>
          </div>
        )}

        {renderEdgeZones()}

        <AnimatePresence>
          {paneHearts.map((h) => (
            <motion.span
              key={h.id}
              className="clip-heart-burst"
              style={{ left: h.x, top: h.y }}
              initial={{ opacity: 1, scale: 0.4, x: '-50%', y: '-50%' }}
              animate={{
                opacity: 0,
                scale: 1.25,
                x: `calc(-50% + ${h.dx}px)`,
                y: 'calc(-50% - 76px)',
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
              aria-hidden="true"
            >
              <Heart size={36} fill="currentColor" strokeWidth={1.5} />
            </motion.span>
          ))}
        </AnimatePresence>

        <div className="moment-pane-top">
          <span className="moment-pane-pill">
            <strong>{ownerName}</strong>
            <span aria-hidden="true">·</span>
            <span>{timeLabel}</span>
          </span>

          {url && (
            <button
              type="button"
              className="moment-sound-btn"
              aria-label={isUnmuted ? 'Mute clip' : 'Unmute clip'}
              onClick={(e) => {
                e.stopPropagation();
                setUnmutedClipId((curr) => (curr === clip.id ? null : clip.id));
              }}
            >
              {isUnmuted ? (
                <Volume2 size={16} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <VolumeX size={16} strokeWidth={2.2} aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        <AnimatePresence>
          {isReactOpen && (
            <motion.div
              className="moment-quick-popover"
              role="group"
              aria-label="Quick reactions"
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="moment-quick-emojis">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="moment-quick-emoji"
                    aria-label={`React with ${emoji}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playCozyPop();
                      setReactMenuClipId(null);
                      spawnHearts(clip.id, 210, 120);
                      void onQuickReact(clip, emoji);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  className="moment-quick-reply"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReactMenuClipId(null);
                    onOpenClip(clip, 'reply');
                  }}
                >
                  <MessageCircle size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Reply</span>
                </button>
              </div>
              <div className="moment-quick-stickers">
                {PLUSHIE_STICKER_REACTIONS.map((sticker) => (
                  <button
                    key={sticker.token}
                    type="button"
                    className="moment-quick-sticker"
                    aria-label={`${sticker.label} sticker`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playCozyPop();
                      setReactMenuClipId(null);
                      void onQuickReact(clip, sticker.token);
                    }}
                  >
                    <PlushieArt id={sticker.plushieId} size={22} />
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="moment-pane-scrim">
          <div className="moment-pane-meta">
            {caption ? (
              <div className="moment-pane-caption">{caption}</div>
            ) : totalReactionsCount === 0 ? (
              <div className="moment-pane-caption">
                <span className="muted">Double-tap ❤️</span>
              </div>
            ) : null}

            {totalReactionsCount > 0 && (
              <button
                type="button"
                className="moment-reactions-pill"
                aria-label="View reactions and replies"
                onClick={(e) => {
                  e.stopPropagation();
                  setReactMenuClipId(null);
                  onOpenClip(clip, 'reactions');
                }}
              >
                {badgeItems.slice(0, 3).map((item) =>
                  item.sticker ? (
                    <PlushieArt key={item.id} id={item.sticker.plushieId} size={17} />
                  ) : (
                    <span key={item.id}>{item.emoji ?? <Lock size={11} aria-hidden="true" />}</span>
                  ),
                )}
                {badgeItems.length > 3 && (
                  <span className="moment-reactions-more">+{badgeItems.length - 3}</span>
                )}
                {replyCount > 0 && (
                  <span className="inline-icon" style={{ gap: 2 }}>
                    <MessageCircle size={11} strokeWidth={2.2} aria-hidden="true" />
                    {replyCount}
                  </span>
                )}
                {voiceCount > 0 && (
                  <span className="inline-icon" style={{ gap: 2 }}>
                    <Mic size={11} strokeWidth={2.2} aria-hidden="true" />
                    {voiceCount}
                  </span>
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            className={`moment-react-btn ${isReactOpen ? 'active' : ''}`}
            aria-label={isReactOpen ? 'Close reactions' : 'React to clip'}
            aria-expanded={isReactOpen}
            onClick={(e) => {
              e.stopPropagation();
              setReactMenuClipId((curr) => (curr === clip.id ? null : clip.id));
            }}
          >
            <SmilePlus size={17} strokeWidth={2.1} aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <section className="moment-deck" aria-label="Hourly moments">
      {slots.length > 1 && (
        <div className="moment-progress-row" role="tablist" aria-label="Hours of the day">
          {slots.map((slot, idx) => (
            <button
              key={slot.utcHourBucket}
              type="button"
              role="tab"
              aria-selected={idx === safeIndex}
              aria-label={`Hour ${idx + 1} of ${slots.length}`}
              className={`moment-progress-seg ${idx === safeIndex ? 'active' : idx < safeIndex ? 'past' : ''}`}
              onClick={() => onChangeIndex(idx)}
            />
          ))}
        </div>
      )}

      <div className="moment-header-row">
        <div className="moment-time-nav">
          <button
            type="button"
            className="moment-nav-arrow"
            aria-label="Previous hour"
            disabled={!canGoPrev}
            onClick={() => onChangeIndex(safeIndex - 1)}
          >
            <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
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
            </div>
          )}

          <button
            type="button"
            className="moment-nav-arrow"
            aria-label="Next hour"
            disabled={!canGoNext}
            onClick={() => onChangeIndex(safeIndex + 1)}
          >
            <ChevronRight size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>

          {slots.length > 1 && (
            <span className="moment-counter">
              {safeIndex + 1}/{slots.length}
            </span>
          )}
        </div>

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

      <div
        className="moment-stack"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {renderPane(activeSlot.partner, false, partnerVideoRef)}
        {renderPane(activeSlot.mine, true, myVideoRef)}
      </div>
    </section>
  );
}
