import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useDragControls,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  Download,
  Heart,
  Lock,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Play,
  Send,
  SmilePlus,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  deleteClipAndMedia,
  deleteReaction,
  loadDecryptedMediaBlob,
  sendEmojiReaction,
  sendVoiceReaction,
} from '../lib/clipsApi';
import { playCozyPop } from '../lib/cozyAudio';
import {
  fileExtensionForMime,
  formatBytes,
  pickSupportedAudioMimeType,
  saveBlobToDevice,
} from '../lib/media';
import { notifyPartnerActivity } from '../lib/pushApi';
import {
  MAX_CLIP_REPLY_LENGTH,
  PLUSHIE_STICKER_REACTIONS,
  classifyTextReaction,
  encodeClipReply,
  type PlushieStickerReaction,
} from '../lib/reactions';
import { formatError, type ClipReactionRow, type ClipRow, type Profile } from '../lib/supabase';
import { daysUntilExpiry, formatHourSlot } from '../lib/timeline';
import { PlushieArt } from './PlushieArt';
import { Portal } from './Portal';

export interface DecryptedReaction {
  row: ClipReactionRow;
  emoji?: string;
}

interface ClipViewerModalProps {
  clip: ClipRow;
  captionText: string | null;
  reactions: DecryptedReaction[];
  posterName: string;
  myProfile: Profile;
  partnerProfile: Profile | null;
  coupleId: string;
  aesKey: CryptoKey;
  initialPanel?: 'none' | 'reactions' | 'reply';
  onReactionAdded: (row: ClipReactionRow) => void;
  onReactionDeleted: (reactionId: string) => void;
  onClipDeleted: (clipId: string) => void;
  onClose: () => void;
}

const QUICK_EMOJIS = ['❤️', '🥹', '😂', '🔥', '🫂', '✨'];
const MAX_VOICE_MS = 15_000;

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ClipViewerModal({
  clip,
  captionText,
  reactions,
  posterName,
  myProfile,
  partnerProfile,
  coupleId,
  aesKey,
  initialPanel = 'none',
  onReactionAdded,
  onReactionDeleted,
  onClipDeleted,
  onClose,
}: ClipViewerModalProps) {
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [activityOpen, setActivityOpen] = useState(initialPanel === 'reactions');
  const [reactTrayOpen, setReactTrayOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [reactFeedback, setReactFeedback] = useState<{
    id: number;
    emoji?: string;
    sticker?: PlushieStickerReaction;
    label?: string;
  } | null>(null);

  const [voiceUrls, setVoiceUrls] = useState<Record<string, string>>({});
  const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceElapsedMs, setVoiceElapsedMs] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const cancelVoiceRef = useRef(false);
  const voiceUrlsRef = useRef<Record<string, string>>({});
  const feedbackTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const didDragRef = useRef(false);

  const dragControls = useDragControls();
  const dragY = useMotionValue(0);
  const sheetScale = useTransform(dragY, [0, 260], [1, 0.9]);
  const sheetRadius = useTransform(dragY, [0, 140], [0, 24]);
  const backdropOpacity = useTransform(dragY, [0, 260], [1, 0.35]);

  useEffect(() => {
    voiceUrlsRef.current = voiceUrls;
  }, [voiceUrls]);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 3200);
  };

  const triggerFeedback = (payload: string) => {
    const classified = classifyTextReaction(payload);
    if (classified.kind === 'reply') return;
    const id = Date.now();
    if (classified.kind === 'sticker') {
      setReactFeedback({ id, sticker: classified.sticker });
    } else {
      setReactFeedback({ id, emoji: classified.emoji });
    }
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setReactFeedback((curr) => (curr?.id === id ? null : curr));
    }, 950);
  };

  const clearVoiceTimers = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
  };

  const stopVoiceTracks = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    let localUrl: string | null = null;
    setLoadingVideo(true);
    setError(null);
    setProgress(0);

    loadDecryptedMediaBlob({
      storagePath: clip.storage_path,
      iv: clip.media_iv,
      mimeType: clip.mime_type,
      aesKey,
    })
      .then(({ blob, fromCache: hit }) => {
        if (!active) return;
        localUrl = URL.createObjectURL(blob);
        setVideoBlob(blob);
        setVideoUrl(localUrl);
        setFromCache(hit);
      })
      .catch((err) => {
        if (active) setError(formatError(err, 'Could not decrypt this video clip.'));
      })
      .finally(() => {
        if (active) setLoadingVideo(false);
      });

    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [clip.id, clip.storage_path, clip.media_iv, clip.mime_type, aesKey]);

  useEffect(() => {
    if (initialPanel === 'reply') {
      const id = window.setTimeout(() => {
        replyInputRef.current?.focus();
      }, 220);
      return () => window.clearTimeout(id);
    }
  }, [initialPanel]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoUrl) return;
    el.muted = muted;
    el.play()
      .then(() => {
        setNeedsTapToPlay(false);
        setPaused(false);
      })
      .catch(() => {
        setNeedsTapToPlay(true);
        setPaused(true);
      });
  }, [videoUrl, muted]);

  useEffect(() => {
    return () => {
      clearVoiceTimers();
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      cancelVoiceRef.current = true;
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopVoiceTracks();
      for (const url of Object.values(voiceUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const { badgeReactions, textReplies, voiceReactions } = useMemo(() => {
    const badges: Array<{
      row: ClipReactionRow;
      kind: 'emoji' | 'sticker';
      emoji?: string;
      sticker?: PlushieStickerReaction;
    }> = [];
    const replies: Array<{ row: ClipReactionRow; text: string }> = [];
    const voices: DecryptedReaction[] = [];

    for (const item of reactions) {
      if (item.row.kind === 'voice') {
        voices.push(item);
        continue;
      }
      const classified = classifyTextReaction(item.emoji);
      if (classified.kind === 'reply') {
        replies.push({ row: item.row, text: classified.text });
      } else if (classified.kind === 'sticker') {
        badges.push({ row: item.row, kind: 'sticker', sticker: classified.sticker });
      } else {
        badges.push({ row: item.row, kind: 'emoji', emoji: classified.emoji || undefined });
      }
    }

    return { badgeReactions: badges, textReplies: replies, voiceReactions: voices };
  }, [reactions]);

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().then(() => {
        setPaused(false);
        setNeedsTapToPlay(false);
      });
    } else {
      el.pause();
      setPaused(true);
    }
  };

  const handleSave = async () => {
    if (!videoBlob) return;
    setMenuOpen(false);
    setConfirmDelete(false);
    const ext = fileExtensionForMime(clip.mime_type, 'mp4');
    const filename = `kristance-${clip.local_date}-${clip.hour_slot}.${ext}`;
    const outcome = await saveBlobToDevice(videoBlob, filename);
    if (outcome === 'shared') {
      showStatus('Opened Share Sheet — tap "Save Video" to save to Photos.');
    } else if (outcome === 'downloaded') {
      showStatus('Saved video file to device.');
    }
  };

  const handleDeleteClip = async () => {
    setError(null);
    setDeleting(true);
    try {
      await deleteClipAndMedia(
        clip,
        reactions.map((r) => r.row),
      );
      onClipDeleted(clip.id);
    } catch (err) {
      setError(formatError(err, 'Could not delete clip.'));
      setDeleting(false);
    }
  };

  const handleSendReactionPayload = async (payload: string, closeTray = false) => {
    setError(null);
    playCozyPop();
    triggerFeedback(payload);
    if (closeTray) setReactTrayOpen(false);
    try {
      const created = await sendEmojiReaction({
        clipId: clip.id,
        coupleId,
        userId: myProfile.id,
        aesKey,
        emoji: payload,
      });
      onReactionAdded(created);
      void notifyPartnerActivity('clip_reaction');
    } catch (err) {
      setError(formatError(err, 'Could not send reaction.'));
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const encoded = encodeClipReply(replyText);
    if (!encoded || sendingReply) return;
    setError(null);
    setSendingReply(true);
    try {
      const created = await sendEmojiReaction({
        clipId: clip.id,
        coupleId,
        userId: myProfile.id,
        aesKey,
        emoji: encoded,
      });
      playCozyPop();
      setReplyText('');
      replyInputRef.current?.blur();
      onReactionAdded(created);
      void notifyPartnerActivity('clip_reaction');
      showStatus('Reply sent');
    } catch (err) {
      setError(formatError(err, 'Could not send reply.'));
    } finally {
      setSendingReply(false);
    }
  };

  const handleRemoveReaction = async (row: ClipReactionRow) => {
    setError(null);
    try {
      await deleteReaction(row);
      if (voiceUrls[row.id]) {
        URL.revokeObjectURL(voiceUrls[row.id]);
        setVoiceUrls((prev) => {
          const next = { ...prev };
          delete next[row.id];
          return next;
        });
      }
      onReactionDeleted(row.id);
    } catch (err) {
      setError(formatError(err, 'Could not remove reaction.'));
    }
  };

  const handlePlayVoice = async (row: ClipReactionRow) => {
    if (voiceUrls[row.id] || !row.voice_storage_path || !row.voice_iv) return;
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setPaused(true);
    }
    setLoadingVoiceId(row.id);
    setError(null);
    try {
      const { blob } = await loadDecryptedMediaBlob({
        storagePath: row.voice_storage_path,
        iv: row.voice_iv,
        mimeType: row.voice_mime_type || 'audio/mp4',
        aesKey,
      });
      const url = URL.createObjectURL(blob);
      setVoiceUrls((prev) => ({ ...prev, [row.id]: url }));
    } catch (err) {
      setError(formatError(err, 'Could not load voice note.'));
    } finally {
      setLoadingVoiceId(null);
    }
  };

  const stopVoiceRecording = (cancel = false) => {
    cancelVoiceRef.current = cancel;
    clearVoiceTimers();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    } else if (cancel) {
      stopVoiceTracks();
      setRecordingVoice(false);
    }
  };

  const startVoiceRecording = async () => {
    setError(null);
    setReactTrayOpen(false);
    setMenuOpen(false);
    cancelVoiceRef.current = false;
    stopVoiceTracks();

    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this view.');
      return;
    }

    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setPaused(true);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const pickedMime = pickSupportedAudioMimeType();
      const options: MediaRecorderOptions = { audioBitsPerSecond: 48_000 };
      if (pickedMime) options.mimeType = pickedMime;

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = new MediaRecorder(stream);
      }

      chunksRef.current = [];
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        clearVoiceTimers();
        stopVoiceTracks();
        setRecordingVoice(false);

        if (cancelVoiceRef.current) {
          cancelVoiceRef.current = false;
          chunksRef.current = [];
          return;
        }

        const durationMs = Math.max(100, Date.now() - startTimeRef.current);
        const finalMime = recorder.mimeType || pickedMime || 'audio/mp4';
        const blob = new Blob(chunksRef.current, { type: finalMime });

        setSendingVoice(true);
        void sendVoiceReaction({
          clipId: clip.id,
          coupleId,
          userId: myProfile.id,
          aesKey,
          blob,
          mimeType: finalMime,
          durationMs,
        })
          .then((row) => {
            const url = URL.createObjectURL(blob);
            setVoiceUrls((prev) => ({ ...prev, [row.id]: url }));
            onReactionAdded(row);
            void notifyPartnerActivity('clip_reaction');
            showStatus('Voice note sent');
          })
          .catch((err) => {
            setError(formatError(err, 'Could not upload voice note.'));
          })
          .finally(() => {
            setSendingVoice(false);
          });
      };

      startTimeRef.current = Date.now();
      setVoiceElapsedMs(0);
      setRecordingVoice(true);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        setVoiceElapsedMs(Math.min(MAX_VOICE_MS, Date.now() - startTimeRef.current));
      }, 100);
      autoStopRef.current = window.setTimeout(() => stopVoiceRecording(false), MAX_VOICE_MS);
    } catch (err) {
      stopVoiceTracks();
      setError(formatError(err, 'Could not access microphone.'));
    }
  };

  const canPullDismiss = !activityOpen && !menuOpen && !reactTrayOpen && !recordingVoice;
  const recordedTime = formatShortTime(clip.recorded_at);
  const daysLeft = daysUntilExpiry(clip.expires_at);
  const monogram = (posterName.trim().charAt(0) || '?').toUpperCase();
  const isMyClip = clip.user_id === myProfile.id;
  const replyPlaceholder = isMyClip
    ? 'Add a note...'
    : `Reply to ${partnerProfile?.display_name ?? posterName}...`;
  const latestReply = textReplies.length > 0 ? textReplies[textReplies.length - 1] : null;
  const hasTrimmedReply = replyText.trim().length > 0;

  const startPullGesture = (e: React.PointerEvent<HTMLElement>) => {
    if (!canPullDismiss) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, a, audio, .story-overflow-menu')) return;
    didDragRef.current = false;
    dragControls.start(e);
  };

  return (
    <Portal>
      <motion.div
        className="story-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`${posterName}'s clip`}
        style={{ opacity: backdropOpacity }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16 }}
      >
        <motion.div
          className="story-sheet"
          style={{ y: dragY, scale: sheetScale, borderRadius: sheetRadius }}
          initial={{ y: 28, opacity: 0.96 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          drag="y"
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          onDragStart={() => {
            didDragRef.current = true;
          }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 95 || info.velocity.y > 460) {
              onClose();
            } else {
              window.setTimeout(() => {
                didDragRef.current = false;
              }, 80);
            }
          }}
        >
          <div className="story-top" onPointerDown={startPullGesture}>
            <div className="story-progress-track" aria-hidden="true">
              <div className="story-progress-fill" style={{ width: `${progress * 100}%` }} />
            </div>

            <div className="story-header">
              <div className="story-author">
                <span className="story-avatar" aria-hidden="true">{monogram}</span>
                <div className="story-author-meta">
                  <strong>{posterName} · {formatHourSlot(clip.hour_slot)}</strong>
                  <span>{recordedTime} · {daysLeft}d left{fromCache ? ' · cached' : ''}</span>
                </div>
              </div>

              <div className="story-header-actions">
                <button
                  type="button"
                  className="story-icon-btn"
                  aria-label={muted ? 'Unmute clip' : 'Mute clip'}
                  onClick={() => setMuted((m) => !m)}
                >
                  {muted ? (
                    <VolumeX size={18} strokeWidth={2.1} aria-hidden="true" />
                  ) : (
                    <Volume2 size={18} strokeWidth={2.1} aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  className="story-icon-btn"
                  aria-label="Clip options"
                  aria-expanded={menuOpen}
                  onClick={() => {
                    setMenuOpen((o) => !o);
                    setConfirmDelete(false);
                    setReactTrayOpen(false);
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
                    disabled={!videoBlob}
                    onClick={() => void handleSave()}
                  >
                    <Download size={16} strokeWidth={2.1} aria-hidden="true" />
                    <span>Save to iPhone</span>
                    <span className="story-menu-meta">{formatBytes(clip.size_bytes)}</span>
                  </button>

                  {!confirmDelete ? (
                    <button
                      type="button"
                      className="story-menu-row danger"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={16} strokeWidth={2.1} aria-hidden="true" />
                      <span>Delete Clip</span>
                    </button>
                  ) : (
                    <div className="story-menu-confirm">
                      <button
                        type="button"
                        className="story-menu-confirm-btn danger"
                        disabled={deleting}
                        onClick={() => void handleDeleteClip()}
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
            className="story-stage"
            onPointerDown={startPullGesture}
            onClick={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest('button, input, audio, .story-activity-pill')) return;
              if (didDragRef.current) return;
              if (menuOpen) {
                setMenuOpen(false);
                setConfirmDelete(false);
                return;
              }
              if (reactTrayOpen) {
                setReactTrayOpen(false);
                return;
              }
              if (!loadingVideo && !error && videoUrl) {
                handleTogglePlay();
              }
            }}
          >
            {loadingVideo && <div className="vlog-status">Decrypting clip...</div>}
            {!loadingVideo && error && !videoUrl && <div className="vlog-status">{error}</div>}

            {videoUrl && (
              <video
                ref={videoRef}
                className="story-video"
                src={videoUrl}
                playsInline
                autoPlay
                loop
                muted={muted}
                onTimeUpdate={(e) => {
                  const el = e.currentTarget;
                  if (el.duration > 0) {
                    setProgress(Math.min(1, el.currentTime / el.duration));
                  }
                }}
              />
            )}

            {needsTapToPlay && !loadingVideo && (
              <button type="button" className="vlog-tap-play" onClick={handleTogglePlay}>
                <Play size={18} fill="currentColor" aria-hidden="true" />
                <span>Tap to Play</span>
              </button>
            )}

            {paused && !needsTapToPlay && !loadingVideo && !recordingVoice && (
              <button type="button" className="vlog-paused-pill" onClick={handleTogglePlay}>
                <Play size={15} fill="currentColor" aria-hidden="true" />
                <span>Paused · Tap to resume</span>
              </button>
            )}

            <AnimatePresence>
              {reactFeedback && (
                <motion.div
                  key={reactFeedback.id}
                  className="story-react-pop"
                  initial={{ opacity: 0, scale: 0.55, y: 24 }}
                  animate={{ opacity: 1, scale: 1.08, y: -12 }}
                  exit={{ opacity: 0, scale: 0.9, y: -38 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  aria-hidden="true"
                >
                  {reactFeedback.sticker ? (
                    <span className="story-react-pop-sticker">
                      <PlushieArt id={reactFeedback.sticker.plushieId} size={46} />
                      <span>{reactFeedback.sticker.label}</span>
                    </span>
                  ) : (
                    <span>{reactFeedback.emoji}</span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {(error && videoUrl) && (
              <div className="story-toast danger" role="alert">{error}</div>
            )}
            {statusMsg && (
              <div className="story-toast" role="status">{statusMsg}</div>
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
                    setReactTrayOpen(false);
                    setActivityOpen(true);
                  }}
                >
                  {badgeReactions.length > 0 && (
                    <span className="story-activity-badges">
                      {badgeReactions.slice(0, 4).map((item) =>
                        item.kind === 'sticker' && item.sticker ? (
                          <PlushieArt key={item.row.id} id={item.sticker.plushieId} size={18} />
                        ) : (
                          <span key={item.row.id}>{item.emoji ?? <Lock size={12} aria-hidden="true" />}</span>
                        ),
                      )}
                      {badgeReactions.length > 4 && (
                        <span className="story-activity-more">+{badgeReactions.length - 4}</span>
                      )}
                    </span>
                  )}

                  {textReplies.length > 0 && (
                    <span className="story-activity-stat">
                      <MessageCircle size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>{textReplies.length}</span>
                    </span>
                  )}

                  {voiceReactions.length > 0 && (
                    <span className="story-activity-stat">
                      <Mic size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>{voiceReactions.length}</span>
                    </span>
                  )}

                  {latestReply && (
                    <span className="story-activity-preview">
                      “{latestReply.text}”
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="story-dock">
            <AnimatePresence>
              {reactTrayOpen && !recordingVoice && (
                <motion.div
                  className="story-react-tray"
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="story-quick-emojis">
                    {QUICK_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="story-emoji-btn"
                        aria-label={`React with ${emoji}`}
                        onClick={() => void handleSendReactionPayload(emoji, true)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>

                  <div className="story-sticker-strip" role="group" aria-label="Plushie stickers">
                    {PLUSHIE_STICKER_REACTIONS.map((sticker) => (
                      <button
                        key={sticker.token}
                        type="button"
                        className="story-sticker-btn"
                        onClick={() => void handleSendReactionPayload(sticker.token, true)}
                      >
                        <PlushieArt id={sticker.plushieId} size={26} />
                        <span>{sticker.label}</span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {recordingVoice ? (
              <div className="story-rec-bar">
                <span className="story-rec-indicator" aria-hidden="true" />
                <span className="story-rec-time">
                  {(voiceElapsedMs / 1000).toFixed(1)}s / 15s
                </span>
                <button
                  type="button"
                  className="story-rec-cancel"
                  onClick={() => stopVoiceRecording(true)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="story-rec-send"
                  onClick={() => stopVoiceRecording(false)}
                >
                  <Square size={12} fill="currentColor" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </div>
            ) : (
              <form className="story-reply-form" onSubmit={(e) => void handleSendReply(e)}>
                <input
                  ref={replyInputRef}
                  type="text"
                  className="story-reply-input"
                  value={replyText}
                  maxLength={MAX_CLIP_REPLY_LENGTH}
                  placeholder={replyPlaceholder}
                  enterKeyHint="send"
                  onFocus={() => setReactTrayOpen(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                />

                {hasTrimmedReply ? (
                  <button
                    type="submit"
                    className="story-send-btn"
                    disabled={sendingReply}
                    aria-label="Send reply"
                  >
                    <Send size={17} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                ) : (
                  <div className="story-dock-actions">
                    <button
                      type="button"
                      className="story-dock-icon-btn heart"
                      aria-label="Send heart reaction"
                      onClick={() => void handleSendReactionPayload('❤️')}
                    >
                      <Heart size={20} strokeWidth={2.1} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={`story-dock-icon-btn ${reactTrayOpen ? 'active' : ''}`}
                      aria-label="Open reactions"
                      aria-expanded={reactTrayOpen}
                      onClick={() => {
                        setMenuOpen(false);
                        setReactTrayOpen((o) => !o);
                      }}
                    >
                      <SmilePlus size={20} strokeWidth={2.1} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="story-dock-icon-btn"
                      disabled={sendingVoice}
                      aria-label="Record voice note"
                      onClick={() => void startVoiceRecording()}
                    >
                      <Mic size={19} strokeWidth={2.1} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </form>
            )}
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
                  aria-label="Reactions and replies"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 360, damping: 34 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="story-drawer-handle" aria-hidden="true" />
                  <div className="story-drawer-header">
                    <h3>Reactions &amp; Replies</h3>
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
                    {reactions.length === 0 ? (
                      <p className="story-drawer-empty">No reactions or replies yet.</p>
                    ) : (
                      <>
                        {badgeReactions.length > 0 && (
                          <div className="story-drawer-section">
                            <span className="story-drawer-label">Reactions</span>
                            <div className="story-drawer-chips">
                              {badgeReactions.map((item) => {
                                const isMine = item.row.user_id === myProfile.id;
                                const who = isMine ? 'You' : partnerProfile?.display_name ?? 'Partner';
                                return (
                                  <button
                                    key={item.row.id}
                                    type="button"
                                    className={`story-drawer-chip ${isMine ? 'mine' : ''}`}
                                    title={isMine ? 'Tap to remove' : who}
                                    onClick={() => {
                                      if (isMine) void handleRemoveReaction(item.row);
                                    }}
                                  >
                                    {item.kind === 'sticker' && item.sticker ? (
                                      <span className="inline-icon" style={{ gap: 4 }}>
                                        <PlushieArt id={item.sticker.plushieId} size={24} />
                                        <span>{item.sticker.label}</span>
                                      </span>
                                    ) : (
                                      <span>{item.emoji ?? <Lock size={13} aria-hidden="true" />}</span>
                                    )}
                                    <span className="story-drawer-chip-who">{who}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {(textReplies.length > 0 || voiceReactions.length > 0) && (
                          <div className="story-drawer-section">
                            <span className="story-drawer-label">Replies &amp; Voice Notes</span>
                            <div className="story-drawer-list">
                              {textReplies.map(({ row, text }) => {
                                const isMine = row.user_id === myProfile.id;
                                const who = isMine ? 'You' : partnerProfile?.display_name ?? 'Partner';
                                return (
                                  <div key={row.id} className={`story-reply-bubble ${isMine ? 'mine' : ''}`}>
                                    <div className="story-reply-meta">
                                      <strong>{who}</strong>
                                      <span>{formatShortTime(row.created_at)}</span>
                                      {isMine && (
                                        <button
                                          type="button"
                                          className="story-reply-remove"
                                          onClick={() => void handleRemoveReaction(row)}
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>
                                    <p>{text}</p>
                                  </div>
                                );
                              })}

                              {voiceReactions.map(({ row }) => {
                                const isMine = row.user_id === myProfile.id;
                                const who = isMine ? 'You' : partnerProfile?.display_name ?? 'Partner';
                                const sec = ((row.voice_duration_ms ?? 0) / 1000).toFixed(1);
                                const url = voiceUrls[row.id];
                                return (
                                  <div key={row.id} className={`story-reply-bubble ${isMine ? 'mine' : ''}`}>
                                    <div className="story-reply-meta">
                                      <strong>{who} · {sec}s voice</strong>
                                      <span>{formatShortTime(row.created_at)}</span>
                                      {isMine && (
                                        <button
                                          type="button"
                                          className="story-reply-remove"
                                          onClick={() => void handleRemoveReaction(row)}
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>
                                    {url ? (
                                      <audio src={url} controls playsInline style={{ width: '100%' }} />
                                    ) : (
                                      <button
                                        type="button"
                                        className="story-voice-play-btn"
                                        disabled={loadingVoiceId === row.id}
                                        onClick={() => void handlePlayVoice(row)}
                                      >
                                        <Play size={14} fill="currentColor" aria-hidden="true" />
                                        <span>
                                          {loadingVoiceId === row.id
                                            ? 'Decrypting...'
                                            : `Play Voice Note (${sec}s)`}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </Portal>
  );
}
