import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { readOfflineCache } from '../lib/offlineCache';
import { getPlushieOutfit } from '../lib/petLogic';
import {
  MAX_CLIP_REPLY_LENGTH,
  PLUSHIE_STICKER_REACTIONS,
  classifyTextReaction,
  encodeClipReply,
  type PlushieStickerReaction,
} from '../lib/reactions';
import { formatError, type ClipReactionRow, type ClipRow, type PetStateRow, type Profile } from '../lib/supabase';
import { formatClipTimestampForViewer } from '../lib/timeline';
import { useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { PlushieArt } from './PlushieArt';
import { Portal } from './Portal';

export interface DecryptedReaction {
  row: ClipReactionRow;
  emoji?: string;
}

interface ClipViewerModalProps {
  // Single-clip mode
  clip?: ClipRow;
  captionText?: string | null;
  reactions?: DecryptedReaction[];
  posterName?: string;
  // Multi-clip Story playlist mode (Play All)
  clips?: ClipRow[];
  initialIndex?: number;
  captionsMap?: Record<string, string>;
  reactionsMap?: Record<string, DecryptedReaction[]>;
  // Shared props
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
const EDGE_START_PX = 36;
const HOLD_DELAY_MS = 260;
const MOVE_CANCEL_PX = 14;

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
  reactions = [],
  posterName,
  clips,
  initialIndex = 0,
  captionsMap,
  reactionsMap,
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
  const playlist = useMemo(
    () => (clips && clips.length > 0 ? clips : clip ? [clip] : []),
    [clips, clip],
  );
  const isPlaylist = playlist.length > 1;

  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, playlist.length - 1))),
  );
  const safeIndex = Math.max(0, Math.min(index, Math.max(0, playlist.length - 1)));
  const currentClip = playlist[safeIndex] ?? null;

  const currentCaption = currentClip
    ? captionsMap
      ? captionsMap[currentClip.id] ?? null
      : captionText ?? null
    : null;
  const currentReactions = currentClip
    ? reactionsMap
      ? reactionsMap[currentClip.id] ?? []
      : reactions
    : [];
  const currentPosterName = currentClip
    ? posterName && !clips
      ? posterName
      : currentClip.user_id === myProfile.id
        ? myProfile.display_name
        : partnerProfile?.display_name ?? 'Partner'
    : '';

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [nextUrl, setNextUrl] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [paused, setPaused] = useState(false);
  const [holdingPause, setHoldingPause] = useState(false);
  const [muted, setMuted] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [activityOpen, setActivityOpen] = useState(initialPanel === 'reactions');
  const [reactTrayOpen, setReactTrayOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyFocused, setReplyFocused] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [reactFeedback, setReactFeedback] = useState<{
    id: number;
    emoji?: string;
    sticker?: PlushieStickerReaction;
  } | null>(null);

  const [voiceUrls, setVoiceUrls] = useState<Record<string, string>>({});
  const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceElapsedMs, setVoiceElapsedMs] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeFillRef = useRef<HTMLDivElement | null>(null);
  const replyInputRef = useRef<HTMLInputElement | null>(null);

  const urlMapRef = useRef<Map<string, string>>(new Map());
  const blobMapRef = useRef<Map<string, Blob>>(new Map());
  const inFlightRef = useRef<Map<string, Promise<string>>>(new Map());
  const mountedRef = useRef(true);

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

  const holdTimerRef = useRef<number | null>(null);
  const holdActiveRef = useRef(false);
  const pointerDownRef = useRef<{ x: number; y: number; time: number; pointerId: number } | null>(null);
  const didDragRef = useRef(false);
  const closingRef = useRef(false);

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

  const overlayActive =
    activityOpen || menuOpen || reactTrayOpen || recordingVoice || replyFocused;
  const shouldPausePlayback = overlayActive || holdingPause;

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    voiceUrlsRef.current = voiceUrls;
  }, [voiceUrls]);

  // Keep index clamped if playlist shrinks (e.g. clip deleted)
  useEffect(() => {
    if (playlist.length === 0) {
      onClose();
      return;
    }
    setIndex((curr) => Math.max(0, Math.min(curr, playlist.length - 1)));
  }, [playlist.length, onClose]);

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

  const getOrLoadClipUrl = useCallback(
    async (targetClip: ClipRow): Promise<string> => {
      const cached = urlMapRef.current.get(targetClip.id);
      if (cached) return cached;

      const inFlight = inFlightRef.current.get(targetClip.id);
      if (inFlight) return inFlight;

      const promise = loadDecryptedMediaBlob({
        storagePath: targetClip.storage_path,
        iv: targetClip.media_iv,
        mimeType: targetClip.mime_type || 'video/mp4',
        aesKey,
      })
        .then(({ blob }) => {
          const url = URL.createObjectURL(blob);
          if (!mountedRef.current) {
            URL.revokeObjectURL(url);
            return url;
          }
          blobMapRef.current.set(targetClip.id, blob);
          urlMapRef.current.set(targetClip.id, url);
          return url;
        })
        .finally(() => {
          inFlightRef.current.delete(targetClip.id);
        });

      inFlightRef.current.set(targetClip.id, promise);
      return promise;
    },
    [aesKey],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearHoldTimer();
      clearVoiceTimers();
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      cancelVoiceRef.current = true;
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopVoiceTracks();
      for (const url of urlMapRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      urlMapRef.current.clear();
      blobMapRef.current.clear();
      inFlightRef.current.clear();
      for (const url of Object.values(voiceUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  // Load current clip & pre-decrypt next 3 clips in parallel
  useEffect(() => {
    if (!currentClip) return;
    let active = true;
    setError(null);
    setConfirmDelete(false);
    setNeedsTapToPlay(false);

    if (activeFillRef.current) {
      activeFillRef.current.style.transform = 'scaleX(0)';
    }

    const readyUrl = urlMapRef.current.get(currentClip.id);
    if (readyUrl) {
      setVideoUrl(readyUrl);
      setLoadingVideo(false);
    } else {
      setVideoUrl(null);
      setLoadingVideo(true);
      getOrLoadClipUrl(currentClip)
        .then((url) => {
          if (!active) return;
          setVideoUrl(url);
          setLoadingVideo(false);
        })
        .catch((err) => {
          if (!active) return;
          setError(formatError(err, 'Could not decrypt this video clip.'));
          setLoadingVideo(false);
        });
    }

    const upcoming = playlist.slice(safeIndex + 1, safeIndex + 4);
    const nextClip = upcoming[0];
    if (nextClip) {
      const readyNext = urlMapRef.current.get(nextClip.id);
      if (readyNext) {
        setNextUrl(readyNext);
      } else {
        setNextUrl(null);
        void getOrLoadClipUrl(nextClip)
          .then((url) => {
            if (active) setNextUrl(url);
          })
          .catch(() => {});
      }
    } else {
      setNextUrl(null);
    }

    for (const upcomingClip of upcoming.slice(1)) {
      void getOrLoadClipUrl(upcomingClip).catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [currentClip?.id, safeIndex, playlist, getOrLoadClipUrl]);

  useEffect(() => {
    if (initialPanel === 'reply') {
      const id = window.setTimeout(() => {
        replyInputRef.current?.focus();
      }, 220);
      return () => window.clearTimeout(id);
    }
  }, [initialPanel]);

  // Synchronize video playback state with mute, holding pause, and open overlays
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoUrl) return;
    el.muted = muted;
    if (shouldPausePlayback) {
      el.pause();
      setPaused(true);
      return;
    }
    el.play()
      .then(() => {
        setNeedsTapToPlay(false);
        setPaused(false);
      })
      .catch(() => {
        setNeedsTapToPlay(true);
        setPaused(true);
      });
  }, [videoUrl, muted, shouldPausePlayback]);

  // 60fps GPU-composited progress bar via requestAnimationFrame + transform: scaleX()
  useEffect(() => {
    if (loadingVideo || !videoUrl || paused) return;
    let rafId = 0;

    const tick = () => {
      const el = videoRef.current;
      const bar = activeFillRef.current;
      if (el && bar && el.duration > 0 && Number.isFinite(el.duration)) {
        const ratio = Math.max(0, Math.min(1, el.currentTime / el.duration));
        bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [loadingVideo, videoUrl, paused, safeIndex]);

  const { badgeReactions, textReplies, voiceReactions } = useMemo(() => {
    const badges: Array<{
      row: ClipReactionRow;
      kind: 'emoji' | 'sticker';
      emoji?: string;
      sticker?: PlushieStickerReaction;
    }> = [];
    const replies: Array<{ row: ClipReactionRow; text: string }> = [];
    const voices: DecryptedReaction[] = [];

    for (const item of currentReactions) {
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
  }, [currentReactions]);

  const handleNext = () => {
    if (safeIndex + 1 < playlist.length) {
      setIndex(safeIndex + 1);
    } else if (!closingRef.current) {
      closingRef.current = true;
      onClose();
    }
  };

  const handlePrev = () => {
    if (safeIndex > 0) {
      setIndex(safeIndex - 1);
    } else if (videoRef.current) {
      videoRef.current.currentTime = 0;
      if (activeFillRef.current) activeFillRef.current.style.transform = 'scaleX(0)';
      void videoRef.current.play().catch(() => {});
    }
  };

  const handleResumeAutoplay = () => {
    const el = videoRef.current;
    if (!el) return;
    void el.play().then(() => {
      setPaused(false);
      setNeedsTapToPlay(false);
    });
  };

  const handleSave = async () => {
    if (!currentClip) return;
    const blob = blobMapRef.current.get(currentClip.id);
    if (!blob) return;
    setMenuOpen(false);
    setConfirmDelete(false);
    const ext = fileExtensionForMime(currentClip.mime_type, 'mp4');
    const filename = `kristance-${currentClip.local_date}-${currentClip.hour_slot}.${ext}`;
    const outcome = await saveBlobToDevice(blob, filename);
    if (outcome === 'shared') {
      showStatus('Opened Share Sheet — tap "Save Video" to save to Photos.');
    } else if (outcome === 'downloaded') {
      showStatus('Saved video file to device.');
    }
  };

  const handleDeleteClip = async () => {
    if (!currentClip) return;
    setError(null);
    setDeleting(true);
    try {
      await deleteClipAndMedia(
        currentClip,
        currentReactions.map((r) => r.row),
      );
      const deletedId = currentClip.id;
      const remaining = playlist.length - 1;
      setMenuOpen(false);
      setConfirmDelete(false);
      setDeleting(false);
      onClipDeleted(deletedId);
      if (remaining <= 0 && !closingRef.current) {
        closingRef.current = true;
        onClose();
      }
    } catch (err) {
      setError(formatError(err, 'Could not delete clip.'));
      setDeleting(false);
    }
  };

  const handleSendReactionPayload = async (payload: string, closeTray = false) => {
    if (!currentClip) return;
    setError(null);
    playCozyPop();
    triggerFeedback(payload);
    if (closeTray) setReactTrayOpen(false);
    try {
      const created = await sendEmojiReaction({
        clipId: currentClip.id,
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
    if (!currentClip) return;
    const encoded = encodeClipReply(replyText);
    if (!encoded || sendingReply) return;
    setError(null);
    setSendingReply(true);
    try {
      const created = await sendEmojiReaction({
        clipId: currentClip.id,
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
    if (!currentClip) return;
    setError(null);
    setReactTrayOpen(false);
    setMenuOpen(false);
    cancelVoiceRef.current = false;
    stopVoiceTracks();

    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this view.');
      return;
    }

    const targetClipId = currentClip.id;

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
          clipId: targetClipId,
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

  const canPullDismiss = !overlayActive;

  const startPullGesture = (e: React.PointerEvent<HTMLElement>) => {
    if (!canPullDismiss) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, a, audio, .story-overflow-menu')) return;
    if (e.clientX <= EDGE_START_PX) return; // Leave left edge for horizontal swipe-back
    didDragRef.current = false;
    dragControls.start(e);
  };

  const handleEdgeTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canPullDismiss || closingRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (!touch || touch.clientX > EDGE_START_PX) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, audio')) return;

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
      if (dx > 10 && dx > Math.abs(dy) * 1.25) {
        state.locked = true;
        clearHoldTimer();
        if (holdActiveRef.current) {
          holdActiveRef.current = false;
          setHoldingPause(false);
        }
      } else {
        return;
      }
    }

    edgeX.set(Math.max(0, dx));
  };

  const finishEdgeSwipe = (cancelled = false) => {
    const state = edgeSwipeRef.current;
    edgeSwipeRef.current = null;
    if (!state || !state.locked) return;

    const currentX = edgeX.get();
    const dt = Math.max(1, Date.now() - state.startTime);
    const velocity = currentX / dt;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const shouldClose =
      !cancelled && (currentX > Math.min(110, vw * 0.28) || velocity > 0.45);

    if (shouldClose && !closingRef.current) {
      closingRef.current = true;
      void animate(edgeX, vw, {
        duration: 0.16,
        ease: [0.32, 0.72, 0, 1],
      }).then(() => {
        onClose();
      });
    } else {
      void animate(edgeX, 0, {
        type: 'spring',
        stiffness: 420,
        damping: 36,
      });
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, audio, .story-activity-pill, .story-overflow-menu')) return;

    startPullGesture(e);

    if (overlayActive) return;

    clearHoldTimer();
    holdActiveRef.current = false;
    pointerDownRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
      pointerId: e.pointerId,
    };

    if (!loadingVideo && videoUrl && e.clientX > EDGE_START_PX) {
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (didDragRef.current || edgeSwipeRef.current?.locked) return;
        holdActiveRef.current = true;
        setHoldingPause(true);
      }, HOLD_DELAY_MS);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const down = pointerDownRef.current;
    if (!down || down.pointerId !== e.pointerId) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > MOVE_CANCEL_PX) {
      clearHoldTimer();
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    clearHoldTimer();

    if (holdActiveRef.current) {
      holdActiveRef.current = false;
      pointerDownRef.current = null;
      setHoldingPause(false);
      return;
    }

    const down = pointerDownRef.current;
    pointerDownRef.current = null;
    if (cancelled || !down || down.pointerId !== e.pointerId) return;
    if (didDragRef.current || edgeSwipeRef.current?.locked) return;

    const elapsed = Date.now() - down.time;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (elapsed > 300 || dist > MOVE_CANCEL_PX) return;

    if (menuOpen) {
      setMenuOpen(false);
      setConfirmDelete(false);
      return;
    }
    if (reactTrayOpen) {
      setReactTrayOpen(false);
      return;
    }

    if (isPlaylist) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX < 0.35) {
        handlePrev();
      } else {
        if (safeIndex + 1 >= playlist.length) {
          e.preventDefault();
        }
        handleNext();
      }
    } else if (!closingRef.current) {
      e.preventDefault();
      closingRef.current = true;
      onClose();
    }
  };

  if (!currentClip) return null;

  const liveMyTz = useLiveDeviceTimezone();
  const clipTs = formatClipTimestampForViewer(
    currentClip.recorded_at,
    liveMyTz,
    partnerProfile?.timezone,
  );
  const monogram = (currentPosterName.trim().charAt(0) || '?').toUpperCase();
  const isMyClip = currentClip.user_id === myProfile.id;
  const replyPlaceholder = isMyClip
    ? 'Add a note...'
    : `Reply to ${partnerProfile?.display_name ?? currentPosterName}...`;
  const latestReply = textReplies.length > 0 ? textReplies[textReplies.length - 1] : null;
  const hasTrimmedReply = replyText.trim().length > 0;
  const currentBlobReady = blobMapRef.current.has(currentClip.id);
  const petCache = readOfflineCache<PetStateRow>(`pet_state:${coupleId}`);
  const stickerOutfit = (id: PlushieStickerReaction['plushieId']) =>
    petCache ? getPlushieOutfit(petCache, id) : 'none';

  return (
    <Portal>
      <motion.div
        className="story-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={`${currentPosterName}'s clip`}
        style={{ opacity: backdropOpacity }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16 }}
      >
        <motion.div
          className={`story-sheet ${holdingPause ? 'is-holding' : ''}`}
          style={{ x: edgeX, y: dragY, scale: sheetScale, borderRadius: sheetRadius }}
          initial={{ y: 28, opacity: 0.96 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          drag="y"
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          onDrag={(_, info) => {
            if (Math.abs(info.offset.y) > 12) {
              didDragRef.current = true;
              clearHoldTimer();
              if (holdActiveRef.current) {
                holdActiveRef.current = false;
                setHoldingPause(false);
              }
            }
          }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 95 || info.velocity.y > 460) {
              if (!closingRef.current) {
                closingRef.current = true;
                onClose();
              }
            } else {
              window.setTimeout(() => {
                didDragRef.current = false;
              }, 60);
            }
          }}
          onTouchStart={handleEdgeTouchStart}
          onTouchMove={handleEdgeTouchMove}
          onTouchEnd={() => finishEdgeSwipe(false)}
          onTouchCancel={() => finishEdgeSwipe(true)}
        >
          <div className="story-top" onPointerDown={startPullGesture}>
            <div className="story-progress-row" aria-hidden="true">
              {playlist.map((item, i) => (
                <div key={item.id} className="story-progress-seg">
                  <div
                    ref={i === safeIndex ? activeFillRef : null}
                    className="story-progress-fill"
                    style={{
                      transform:
                        i < safeIndex ? 'scaleX(1)' : i === safeIndex ? 'scaleX(0)' : 'scaleX(0)',
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="story-header">
              <div className="story-author">
                <span className="story-avatar" aria-hidden="true">{monogram}</span>
                <div className="story-author-meta">
                  <strong>{currentPosterName}</strong>
                  <span>
                    {clipTs.spelledDate} · {clipTs.myTime}
                    {clipTs.partnerTime ? ` (${clipTs.partnerTime})` : ''}
                    {isPlaylist ? ` · ${safeIndex + 1}/${playlist.length}` : ''}
                  </span>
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
                    disabled={!currentBlobReady}
                    onClick={() => void handleSave()}
                  >
                    <Download size={16} strokeWidth={2.1} aria-hidden="true" />
                    <span>Save to iPhone</span>
                    <span className="story-menu-meta">{formatBytes(currentClip.size_bytes)}</span>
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
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={(e) => handleStagePointerUp(e, false)}
            onPointerCancel={(e) => handleStagePointerUp(e, true)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {loadingVideo && <div className="vlog-status">Decrypting clip...</div>}
            {!loadingVideo && error && !videoUrl && <div className="vlog-status">{error}</div>}

            {videoUrl && (
              <video
                ref={videoRef}
                className="story-video"
                src={videoUrl}
                preload="auto"
                playsInline
                loop={!isPlaylist}
                muted={muted}
                onEnded={isPlaylist ? handleNext : undefined}
              />
            )}

            {nextUrl && nextUrl !== videoUrl && (
              <video
                src={nextUrl}
                preload="auto"
                playsInline
                muted
                aria-hidden="true"
                tabIndex={-1}
                style={{
                  position: 'absolute',
                  width: 1,
                  height: 1,
                  opacity: 0,
                  pointerEvents: 'none',
                }}
              />
            )}

            {needsTapToPlay && !loadingVideo && (
              <button type="button" className="vlog-tap-play" onClick={handleResumeAutoplay}>
                <Play size={18} fill="currentColor" aria-hidden="true" />
                <span>Tap to Play</span>
              </button>
            )}

            <div className="story-react-pop-anchor" aria-hidden="true">
              <AnimatePresence>
                {reactFeedback && (
                  <motion.div
                    key={reactFeedback.id}
                    className="story-react-pop"
                    initial={{ opacity: 0, scale: 0.55, y: 24 }}
                    animate={{ opacity: 1, scale: 1.08, y: -12 }}
                    exit={{ opacity: 0, scale: 0.9, y: -38 }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {reactFeedback.sticker ? (
                      <span className="story-react-pop-sticker">
                        <PlushieArt id={reactFeedback.sticker.plushieId} size={46} outfitId={stickerOutfit(reactFeedback.sticker.plushieId)} />
                        <span>{reactFeedback.sticker.label}</span>
                      </span>
                    ) : (
                      <span>{reactFeedback.emoji}</span>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {error && videoUrl && (
              <div className="story-toast danger" role="alert">{error}</div>
            )}
            {statusMsg && (
              <div className="story-toast" role="status">{statusMsg}</div>
            )}

            <div className="story-stage-bottom">
              {currentCaption && <div className="story-caption">{currentCaption}</div>}

              {currentReactions.length > 0 && (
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
                          <PlushieArt key={item.row.id} id={item.sticker.plushieId} size={18} outfitId={stickerOutfit(item.sticker.plushieId)} />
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
                        <PlushieArt id={sticker.plushieId} size={26} outfitId={stickerOutfit(sticker.plushieId)} />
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
                  onFocus={() => {
                    setReplyFocused(true);
                    setReactTrayOpen(false);
                  }}
                  onBlur={() => setReplyFocused(false)}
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
                    {currentReactions.length === 0 ? (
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
                                        <PlushieArt id={item.sticker.plushieId} size={24} outfitId={stickerOutfit(item.sticker.plushieId)} />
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
