import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  Download,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Send,
  SmilePlus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { loadDecryptedMediaBlob, warmMediaCache } from '../lib/clipsApi';
import { playCozyPop } from '../lib/cozyAudio';
import { formatBytes, saveBlobToDevice } from '../lib/media';
import {
  deleteOotdPost,
  deleteOotdReaction,
  sendOotdReaction,
  toggleOotdFavorite,
} from '../lib/ootdApi';
import { notifyPartnerActivity } from '../lib/pushApi';
import { formatError, type OotdPostRow, type OotdReactionRow, type Profile } from '../lib/supabase';
import { daysUntilExpiry, formatSpelledOutDate } from '../lib/timeline';
import { Portal } from './Portal';

export interface DecryptedOotdReaction {
  row: OotdReactionRow;
  content: string;
}

interface OotdViewerModalProps {
  post: OotdPostRow;
  captionText: string | null;
  reactions: DecryptedOotdReaction[];
  posterName: string;
  myProfile: Profile;
  partnerProfile: Profile | null;
  coupleId: string;
  aesKey: CryptoKey;
  onFavoriteChanged: (updated: OotdPostRow) => void;
  onReactionAdded: (row: OotdReactionRow) => void;
  onReactionDeleted: (reactionId: string) => void;
  onDeleted: (postId: string) => void;
  onClose: () => void;
}

const OOTD_EMOJIS = ['😍', '🔥', '🥹', '✨', '💖', '👏'];
const QUICK_NOTES = [
  'Obsessed',
  'Stealing that hoodie',
  '10/10 fit',
  'Wear this when I see you',
  'Love this fit!',
];
const EDGE_START_PX = 36;

export function OotdViewerModal({
  post,
  captionText,
  reactions,
  posterName,
  myProfile,
  partnerProfile,
  coupleId,
  aesKey,
  onFavoriteChanged,
  onReactionAdded,
  onReactionDeleted,
  onDeleted,
  onClose,
}: OotdViewerModalProps) {
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [noteDraft, setNoteDraft] = useState('');
  const [sendingNote, setSendingNote] = useState(false);
  const [busyFav, setBusyFav] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [burstHearts, setBurstHearts] = useState<Array<{ id: number; x: number; y: number; dx: number }>>([]);

  const statusTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const didDragRef = useRef(false);
  const closingRef = useRef(false);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  const dragControls = useDragControls();
  const dragY = useMotionValue(0);
  const edgeX = useMotionValue(0);
  const sheetScale = useTransform(dragY, [0, 260], [1, 0.9]);
  const sheetRadius = useTransform(dragY, [0, 140], [0, 24]);
  const backdropOpacity = useTransform([dragY, edgeX], ([y, x]: number[]) => {
    const fy = 1 - Math.min(1, Math.max(0, y) / 280) * 0.65;
    const fx = 1 - Math.min(1, Math.max(0, x) / 320) * 0.72;
    return Math.min(fy, fx);
  });
  const edgeSwipeRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    locked: boolean;
    cancelled: boolean;
  } | null>(null);

  const showStatus = (msg: string, ms = 1600) => {
    setStatusMsg(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), ms);
  };

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (activityOpen) {
        setActivityOpen(false);
        return;
      }
      if (menuOpen) {
        setMenuOpen(false);
        setConfirmDelete(false);
        return;
      }
      if (trayOpen) {
        setTrayOpen(false);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activityOpen, menuOpen, trayOpen, onClose]);

  useEffect(() => {
    let active = true;
    let url: string | null = null;
    setLoading(true);
    setError(null);

    loadDecryptedMediaBlob({
      storagePath: post.storage_path,
      iv: post.media_iv,
      mimeType: post.mime_type || 'image/jpeg',
      aesKey,
    })
      .then(({ blob }) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPhotoBlob(blob);
        setPhotoUrl(url);
      })
      .catch((err) => {
        if (active) setError(formatError(err, 'Could not decrypt this photo.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [post.id, post.storage_path, post.media_iv, post.mime_type, aesKey]);

  const handleToggleFav = async () => {
    if (busyFav) return;
    setError(null);
    setBusyFav(true);
    try {
      const nextFav = !post.is_favorite;
      const updated = await toggleOotdFavorite(post.id, nextFav);
      if (nextFav) {
        void warmMediaCache([post.storage_path]);
        playCozyPop();
      }
      onFavoriteChanged(updated);
      showStatus(nextFav ? 'Favorited!' : 'Removed from favorites');
    } catch (err) {
      setError(formatError(err, 'Could not update favorite.'));
    } finally {
      setBusyFav(false);
    }
  };

  const handleSendReaction = async (kind: 'emoji' | 'note', content: string, closeTray = false) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    setError(null);
    if (closeTray) setTrayOpen(false);
    if (kind === 'note') setSendingNote(true);
    try {
      const created = await sendOotdReaction({
        postId: post.id,
        coupleId,
        userId: myProfile.id,
        aesKey,
        kind,
        content: trimmed,
      });
      playCozyPop();
      if (kind === 'note') {
        setNoteDraft('');
        noteInputRef.current?.blur();
        showStatus('Note sent');
      } else {
        showStatus(trimmed);
      }
      onReactionAdded(created);
      void notifyPartnerActivity('ootd_reaction');
    } catch (err) {
      setError(formatError(err, 'Could not send reaction.'));
    } finally {
      if (kind === 'note') setSendingNote(false);
    }
  };

  const handleRemoveReaction = async (id: string) => {
    setError(null);
    try {
      await deleteOotdReaction(id);
      onReactionDeleted(id);
    } catch (err) {
      setError(formatError(err, 'Could not remove reaction.'));
    }
  };

  const handleSave = async () => {
    if (!photoBlob) return;
    setMenuOpen(false);
    setConfirmDelete(false);
    const outcome = await saveBlobToDevice(photoBlob, `kristance-ootd-${post.local_date}.jpg`);
    if (outcome === 'shared') {
      showStatus('Opened Share Sheet');
    } else if (outcome === 'downloaded') {
      showStatus('Saved image');
    }
  };

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      await deleteOotdPost(post);
      onDeleted(post.id);
    } catch (err) {
      setError(formatError(err, 'Could not delete outfit photo.'));
      setDeleting(false);
    }
  };

  const spawnHearts = (x: number, y: number) => {
    const baseId = Date.now();
    const spawned = [
      { id: baseId, x, y, dx: 0 },
      { id: baseId + 1, x: x - 18, y: y + 8, dx: -16 },
      { id: baseId + 2, x: x + 18, y: y + 8, dx: 16 },
    ];
    setBurstHearts((curr) => [...curr, ...spawned]);
    window.setTimeout(() => {
      setBurstHearts((curr) => curr.filter((h) => h.id < baseId || h.id > baseId + 2));
    }, 860);
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, .story-activity-pill, .story-overflow-menu')) return;
    if (didDragRef.current) return;
    if (menuOpen) {
      setMenuOpen(false);
      setConfirmDelete(false);
      return;
    }
    if (trayOpen) {
      setTrayOpen(false);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    const now = Date.now();
    const prev = lastTapRef.current;

    if (prev && now - prev.time < 270 && Math.hypot(relX - prev.x, relY - prev.y) < 64) {
      lastTapRef.current = null;
      spawnHearts(relX, relY);
      void handleSendReaction('emoji', '💖');
      return;
    }
    lastTapRef.current = { time: now, x: relX, y: relY };
  };

  const canDismissDrag = !activityOpen && !menuOpen && !trayOpen;

  const startPullGesture = (e: React.PointerEvent<HTMLElement>) => {
    if (!canDismissDrag) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, .story-overflow-menu')) return;
    if (e.clientX <= EDGE_START_PX) return;
    didDragRef.current = false;
    dragControls.start(e);
  };

  const handleEdgeTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canDismissDrag || closingRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch || touch.clientX > EDGE_START_PX) return;
    edgeSwipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      locked: false,
      cancelled: false,
    };
  };

  const handleEdgeTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = edgeSwipeRef.current;
    if (!state || state.cancelled || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - state.startX;
    const dy = touch.clientY - state.startY;
    if (!state.locked) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
        state.cancelled = true;
        return;
      }
      if (dx > 10 && dx > Math.abs(dy) * 1.25) state.locked = true;
      else return;
    }
    edgeX.set(Math.max(0, dx));
  };

  const finishEdgeSwipe = (cancelled = false) => {
    const state = edgeSwipeRef.current;
    edgeSwipeRef.current = null;
    if (!state || !state.locked) return;
    const currentX = edgeX.get();
    const velocity = currentX / Math.max(1, Date.now() - state.startTime);
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    if (!cancelled && (currentX > Math.min(110, vw * 0.28) || velocity > 0.45) && !closingRef.current) {
      closingRef.current = true;
      void animate(edgeX, vw, { duration: 0.16, ease: [0.32, 0.72, 0, 1] }).then(onClose);
    } else {
      void animate(edgeX, 0, { type: 'spring', stiffness: 420, damping: 36 });
    }
  };

  const daysLeft = daysUntilExpiry(post.expires_at);
  const emojiReactions = reactions.filter((r) => r.row.kind === 'emoji');
  const noteReactions = reactions.filter((r) => r.row.kind === 'note');
  const latestNote = noteReactions.length > 0 ? noteReactions[noteReactions.length - 1] : null;
  const spelledDate = formatSpelledOutDate(`${post.local_date}T12:00:00`);
  const monogram = (posterName.trim().charAt(0) || '?').toUpperCase();
  const isMine = post.user_id === myProfile.id;
  const placeholder = isMine
    ? 'Add a fit note...'
    : `Compliment ${partnerProfile?.display_name ?? posterName}'s fit...`;

  return (
    <Portal>
      <motion.div
        className="story-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`${posterName}'s outfit`}
        style={{ opacity: backdropOpacity }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
      >
        <motion.div
          className="story-sheet"
          style={{ x: edgeX, y: dragY, scale: sheetScale, borderRadius: sheetRadius }}
          initial={{ y: 28, opacity: 0.96 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          drag="y"
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.92 }}
          onDragStart={() => {
            didDragRef.current = true;
          }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 95 || info.velocity.y > 460) {
              if (!closingRef.current) {
                closingRef.current = true;
                const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
                void animate(dragY, vh, {
                  duration: 0.16,
                  ease: [0.32, 0.72, 0, 1],
                }).then(onClose);
              }
            } else {
              window.setTimeout(() => {
                didDragRef.current = false;
              }, 80);
            }
          }}
          onTouchStart={handleEdgeTouchStart}
          onTouchMove={handleEdgeTouchMove}
          onTouchEnd={() => finishEdgeSwipe(false)}
          onTouchCancel={() => finishEdgeSwipe(true)}
        >
          <div className="story-top" onPointerDown={startPullGesture}>
            <div className="story-header">
              <div className="story-author">
                <span className="story-avatar" aria-hidden="true">{monogram}</span>
                <div className="story-author-meta">
                  <strong>{posterName}&apos;s Fit</strong>
                  <span>{spelledDate} · {post.is_favorite ? 'Kept' : `${daysLeft}d left`}</span>
                </div>
              </div>

              <div className="story-header-actions">
                <button
                  type="button"
                  className={`story-icon-btn ${post.is_favorite ? 'is-starred' : ''}`}
                  aria-label={post.is_favorite ? 'Remove favorite' : 'Favorite outfit'}
                  disabled={busyFav}
                  onClick={() => void handleToggleFav()}
                >
                  <Star
                    size={17}
                    strokeWidth={2.1}
                    fill={post.is_favorite ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  className="story-icon-btn"
                  aria-label="Outfit options"
                  aria-expanded={menuOpen}
                  onClick={() => {
                    setMenuOpen((o) => !o);
                    setConfirmDelete(false);
                    setTrayOpen(false);
                  }}
                >
                  <MoreHorizontal size={19} strokeWidth={2.2} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  className="story-icon-btn"
                  aria-label="Close"
                  onClick={onClose}
                >
                  <X size={19} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            </div>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  className="story-overflow-menu"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                >
                  <button
                    type="button"
                    className="story-menu-row"
                    disabled={!photoBlob}
                    onClick={() => void handleSave()}
                  >
                    <Download size={16} strokeWidth={2.1} aria-hidden="true" />
                    <span>Save to iPhone</span>
                    <span className="story-menu-meta">{formatBytes(post.size_bytes)}</span>
                  </button>

                  {!confirmDelete ? (
                    <button
                      type="button"
                      className="story-menu-row danger"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={16} strokeWidth={2.1} aria-hidden="true" />
                      <span>Delete Outfit</span>
                    </button>
                  ) : (
                    <div className="story-menu-confirm">
                      <button
                        type="button"
                        className="story-menu-confirm-btn danger"
                        disabled={deleting}
                        onClick={() => void handleDelete()}
                      >
                        {deleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        className="story-menu-confirm-btn"
                        disabled={deleting}
                        onClick={() => setConfirmDelete(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div
            className="story-stage ootd-lb-stage"
            onPointerDown={startPullGesture}
            onClick={handleStageClick}
          >
            {loading && <div className="vlog-status">Decrypting photo...</div>}
            {!loading && error && !photoUrl && <div className="vlog-status">{error}</div>}
            {photoUrl && (
              <img
                src={photoUrl}
                alt={`${posterName} outfit`}
                className="ootd-lb-img"
                draggable={false}
              />
            )}

            <AnimatePresence>
              {burstHearts.map((h) => (
                <motion.span
                  key={h.id}
                  className="clip-heart-burst"
                  style={{ left: h.x, top: h.y }}
                  initial={{ opacity: 1, scale: 0.4, x: '-50%', y: '-50%' }}
                  animate={{
                    opacity: 0,
                    scale: 1.35,
                    x: `calc(-50% + ${h.dx}px)`,
                    y: 'calc(-50% - 86px)',
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
                  aria-hidden="true"
                >
                  <Heart size={40} fill="currentColor" strokeWidth={1.5} />
                </motion.span>
              ))}
            </AnimatePresence>

            {error && photoUrl && (
              <div className="story-toast danger" role="alert">{error}</div>
            )}

            <div className="story-stage-bottom">
              {captionText && <div className="story-caption">{captionText}</div>}

              {reactions.length > 0 && (
                <button
                  type="button"
                  className="story-activity-pill"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                    setTrayOpen(false);
                    setActivityOpen(true);
                  }}
                >
                  {emojiReactions.length > 0 && (
                    <span className="story-activity-badges">
                      {emojiReactions.slice(0, 4).map((item) => (
                        <span key={item.row.id}>{item.content}</span>
                      ))}
                      {emojiReactions.length > 4 && (
                        <span className="story-activity-more">+{emojiReactions.length - 4}</span>
                      )}
                    </span>
                  )}

                  {noteReactions.length > 0 && (
                    <span className="story-activity-stat">
                      <MessageCircle size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>{noteReactions.length}</span>
                    </span>
                  )}

                  {latestNote && (
                    <span className="story-activity-preview">“{latestNote.content}”</span>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="story-dock">
            <AnimatePresence>
              {trayOpen && (
                <motion.div
                  className="story-react-tray"
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="story-quick-emojis">
                    {OOTD_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="story-emoji-btn"
                        aria-label={`React with ${emoji}`}
                        onClick={() => void handleSendReaction('emoji', emoji, true)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <div className="ootd-lb-quick-notes">
                    {QUICK_NOTES.map((text) => (
                      <button
                        key={text}
                        type="button"
                        className="ootd-lb-note-chip"
                        onClick={() => void handleSendReaction('note', text, true)}
                      >
                        “{text}”
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <form
              className="story-reply-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendReaction('note', noteDraft);
              }}
            >
              <input
                ref={noteInputRef}
                type="text"
                className="story-reply-input"
                placeholder={placeholder}
                maxLength={120}
                enterKeyHint="send"
                value={noteDraft}
                onFocus={() => setTrayOpen(false)}
                onChange={(e) => setNoteDraft(e.target.value)}
              />
              {noteDraft.trim().length > 0 ? (
                <button
                  type="submit"
                  className="story-send-btn"
                  disabled={sendingNote}
                  aria-label="Send compliment"
                >
                  <Send size={17} strokeWidth={2.2} aria-hidden="true" />
                </button>
              ) : (
                <div className="story-dock-actions">
                  <button
                    type="button"
                    className="story-dock-icon-btn heart"
                    aria-label="Send heart reaction"
                    onClick={() => void handleSendReaction('emoji', '💖')}
                  >
                    <Heart size={20} strokeWidth={2.1} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={`story-dock-icon-btn ${trayOpen ? 'active' : ''}`}
                    aria-label="Open reactions and quick notes"
                    aria-expanded={trayOpen}
                    onClick={() => {
                      setMenuOpen(false);
                      setTrayOpen((o) => !o);
                    }}
                  >
                    <SmilePlus size={20} strokeWidth={2.1} aria-hidden="true" />
                  </button>
                </div>
              )}
            </form>
          </div>

          <AnimatePresence>
            {activityOpen && (
              <motion.div
                className="story-drawer-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => setActivityOpen(false)}
              >
                <motion.div
                  className="story-drawer"
                  role="dialog"
                  aria-label="Reactions and notes"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="story-drawer-handle" aria-hidden="true" />
                  <div className="story-drawer-header">
                    <h3>Reactions &amp; Notes</h3>
                    <button
                      type="button"
                      className="story-icon-btn subtle"
                      aria-label="Close reactions"
                      onClick={() => setActivityOpen(false)}
                    >
                      <X size={18} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="story-drawer-scroll">
                    {emojiReactions.length > 0 && (
                      <div className="story-drawer-section">
                        <span className="story-drawer-label">Reactions</span>
                        <div className="story-drawer-chips">
                          {emojiReactions.map(({ row, content }) => {
                            const mine = row.user_id === myProfile.id;
                            const who = mine ? 'You' : partnerProfile?.display_name ?? 'Partner';
                            return (
                              <button
                                key={row.id}
                                type="button"
                                className={`story-drawer-chip ${mine ? 'mine' : ''}`}
                                onClick={() => {
                                  if (mine) void handleRemoveReaction(row.id);
                                }}
                              >
                                <span>{content}</span>
                                <span className="story-drawer-chip-who">{who}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {noteReactions.length > 0 && (
                      <div className="story-drawer-section">
                        <span className="story-drawer-label">Notes</span>
                        <div className="story-drawer-list">
                          {noteReactions.map(({ row, content }) => {
                            const mine = row.user_id === myProfile.id;
                            const who = mine ? 'You' : partnerProfile?.display_name ?? 'Partner';
                            return (
                              <div key={row.id} className={`story-reply-bubble ${mine ? 'mine' : ''}`}>
                                <div className="story-reply-meta">
                                  <strong>{who}</strong>
                                  {mine && (
                                    <button
                                      type="button"
                                      className="story-reply-remove"
                                      onClick={() => void handleRemoveReaction(row.id)}
                                    >
                                      Remove
                                    </button>
                                  )}
                                </div>
                                <p>{content}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <AnimatePresence>
          {statusMsg && (
            <div className="sheet-toast-wrap">
              <motion.div
                className="sheet-toast-pill"
                role="status"
                initial={{ opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.94 }}
                transition={{ duration: 0.16 }}
              >
                {statusMsg}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </Portal>
  );
}
