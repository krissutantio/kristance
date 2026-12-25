import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Heart, Lock, Mic, Play, Square, Trash2 } from 'lucide-react';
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
  PLUSHIE_STICKER_REACTIONS,
  parseStickerReaction,
} from '../lib/reactions';
import { formatError, type ClipReactionRow, type ClipRow, type Profile } from '../lib/supabase';
import { daysUntilExpiry, formatHourSlot } from '../lib/timeline';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { PlushieArt } from './PlushieArt';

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
  onReactionAdded: (row: ClipReactionRow) => void;
  onReactionDeleted: (reactionId: string) => void;
  onClipDeleted: (clipId: string) => void;
  onClose: () => void;
}

const QUICK_EMOJIS = ['❤️', '🥹', '😂', '🔥', '🫂', '✨'];
const MAX_VOICE_MS = 15_000;

export function ClipViewerModal({
  clip,
  captionText,
  reactions,
  posterName,
  myProfile,
  partnerProfile,
  coupleId,
  aesKey,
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

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [voiceUrls, setVoiceUrls] = useState<Record<string, string>>({});
  const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceElapsedMs, setVoiceElapsedMs] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [burstHearts, setBurstHearts] = useState<Array<{ id: number; x: number; y: number; dx: number }>>([]);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const voiceUrlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    voiceUrlsRef.current = voiceUrls;
  }, [voiceUrls]);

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
    return () => {
      clearVoiceTimers();
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopVoiceTracks();
      for (const url of Object.values(voiceUrlsRef.current)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const handleSave = async () => {
    if (!videoBlob) return;
    setStatusMsg(null);
    const ext = fileExtensionForMime(clip.mime_type, 'mp4');
    const filename = `kristance-${clip.local_date}-${clip.hour_slot}.${ext}`;
    const outcome = await saveBlobToDevice(videoBlob, filename);
    if (outcome === 'shared') {
      setStatusMsg('Opened Share Sheet — tap "Save Video" to add to Photos.');
    } else if (outcome === 'downloaded') {
      setStatusMsg('Saved video file to device.');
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

  const handleEmojiTap = async (emoji: string) => {
    setError(null);
    playCozyPop();
    try {
      const created = await sendEmojiReaction({
        clipId: clip.id,
        coupleId,
        userId: myProfile.id,
        aesKey,
        emoji,
      });
      onReactionAdded(created);
      void notifyPartnerActivity('clip_reaction');
    } catch (err) {
      setError(formatError(err, 'Could not send reaction.'));
    }
  };

  const handleVideoFramePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    // Ignore taps inside native iOS video control bar at the bottom
    if (relY > rect.height - 56) return;
    const now = Date.now();
    const relX = e.clientX - rect.left;
    const prev = lastTapRef.current;
    if (prev && now - prev.time < 290 && Math.hypot(relX - prev.x, relY - prev.y) < 60) {
      lastTapRef.current = null;
      const baseId = now;
      const spawned = [
        { id: baseId, x: relX, y: relY, dx: 0 },
        { id: baseId + 1, x: relX - 18, y: relY + 8, dx: -16 },
        { id: baseId + 2, x: relX + 18, y: relY + 8, dx: 16 },
      ];
      setBurstHearts((curr) => [...curr, ...spawned]);
      window.setTimeout(() => {
        setBurstHearts((curr) => curr.filter((h) => h.id < baseId || h.id > baseId + 2));
      }, 880);
      void handleEmojiTap('❤️');
      return;
    }
    lastTapRef.current = { time: now, x: relX, y: relY };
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

  const stopVoiceRecording = () => {
    clearVoiceTimers();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const startVoiceRecording = async () => {
    setError(null);
    stopVoiceTracks();
    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this view.');
      return;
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
      autoStopRef.current = window.setTimeout(() => stopVoiceRecording(), MAX_VOICE_MS);
    } catch (err) {
      stopVoiceTracks();
      setError(formatError(err, 'Could not access microphone.'));
    }
  };

  const emojiReactions = reactions.filter((r) => r.row.kind === 'emoji');
  const voiceReactions = reactions.filter((r) => r.row.kind === 'voice');
  const recordedTime = new Date(clip.recorded_at).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const daysLeft = daysUntilExpiry(clip.expires_at);

  return (
    <IosSheet
      ariaLabel="View clip"
      onClose={onClose}
      header={
        <ModalHeader
          title={`${posterName} · ${formatHourSlot(clip.hour_slot)}`}
          subtitle={`${recordedTime} · ${formatBytes(clip.size_bytes)} · ${daysLeft}d left${fromCache ? ' · cached' : ''}`}
          leftLabel="Back"
          leftIcon="back"
          onLeftClick={onClose}
        />
      }
    >
      {error && <div className="notice notice-danger">{error}</div>}
      {statusMsg && <div className="notice notice-sage">{statusMsg}</div>}

      <div className="video-frame" onPointerUp={handleVideoFramePointerUp}>
        {loadingVideo && (
          <div className="video-loading-overlay">Decrypting clip...</div>
        )}
        {videoUrl && <video src={videoUrl} controls playsInline autoPlay />}
        <AnimatePresence>
          {burstHearts.map((h) => (
            <motion.span
              key={h.id}
              className="clip-heart-burst"
              style={{ left: h.x, top: h.y }}
              initial={{ opacity: 1, scale: 0.4, x: '-50%', y: '-50%' }}
              animate={{ opacity: 0, scale: 1.35, x: `calc(-50% + ${h.dx}px)`, y: 'calc(-50% - 86px)' }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
              aria-hidden="true"
            >
              <Heart size={42} fill="currentColor" strokeWidth={1.5} />
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      <button
        type="button"
        className="btn btn-primary btn-full"
        disabled={!videoBlob}
        onClick={() => void handleSave()}
      >
        <Download size={18} strokeWidth={2.1} aria-hidden="true" />
        <span>Save to iPhone</span>
      </button>

      {captionText && (
        <div className="card" style={{ padding: '12px 14px' }}>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.4 }}>{captionText}</p>
        </div>
      )}

      <section className="card" style={{ gap: 10 }}>
        <div className="card-header" style={{ alignItems: 'center' }}>
          <h3 className="card-title" style={{ fontSize: 16 }}>React</h3>
          <span className="helper-text">Double-tap video for hearts</span>
        </div>
        <div className="emoji-bar">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="emoji-btn"
              onClick={() => void handleEmojiTap(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className="sticker-react-strip" role="group" aria-label="Plushie stickers">
          {PLUSHIE_STICKER_REACTIONS.map((sticker) => (
            <button
              key={sticker.token}
              type="button"
              className="sticker-react-btn"
              onClick={() => void handleEmojiTap(sticker.token)}
            >
              <PlushieArt id={sticker.plushieId} size={28} />
              <span>{sticker.label}</span>
            </button>
          ))}
        </div>

        {emojiReactions.length > 0 && (
          <div className="reaction-chips">
            {emojiReactions.map(({ row, emoji }) => {
              const isMine = row.user_id === myProfile.id;
              const who = isMine ? 'You' : partnerProfile?.display_name ?? 'Partner';
              const sticker = parseStickerReaction(emoji);
              return (
                <button
                  key={row.id}
                  type="button"
                  className={`reaction-chip ${isMine ? 'mine' : ''} ${sticker ? 'is-sticker' : ''}`}
                  title={isMine ? 'Tap to remove' : who}
                  onClick={() => {
                    if (isMine) void handleRemoveReaction(row);
                  }}
                >
                  {sticker ? (
                    <span className="inline-icon" style={{ gap: 4 }}>
                      <PlushieArt id={sticker.plushieId} size={24} />
                      <span>{sticker.label}</span>
                    </span>
                  ) : (
                    <span>{emoji ?? <Lock size={13} aria-hidden="true" />}</span>
                  )}
                  <span className="reaction-who">{who}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="divider-line" />

        {recordingVoice ? (
          <button
            type="button"
            className="btn btn-danger btn-full"
            onClick={stopVoiceRecording}
          >
            <Square size={16} fill="currentColor" aria-hidden="true" />
            <span>Stop &amp; Send ({(voiceElapsedMs / 1000).toFixed(1)}s / 15s)</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-secondary btn-full"
            disabled={sendingVoice}
            onClick={() => void startVoiceRecording()}
          >
            <Mic size={17} strokeWidth={2} aria-hidden="true" />
            <span>{sendingVoice ? 'Encrypting voice note...' : 'Record Voice Note Reaction'}</span>
          </button>
        )}

        {voiceReactions.length > 0 && (
          <div className="voice-list">
            {voiceReactions.map(({ row }) => {
              const isMine = row.user_id === myProfile.id;
              const who = isMine ? myProfile.display_name : partnerProfile?.display_name ?? 'Partner';
              const sec = ((row.voice_duration_ms ?? 0) / 1000).toFixed(1);
              const url = voiceUrls[row.id];
              return (
                <div key={row.id} className="voice-item">
                  <div className="ping-meta">
                    <strong>{who} · {sec}s voice note</strong>
                    {isMine && (
                      <button
                        type="button"
                        className="link-btn danger"
                        onClick={() => void handleRemoveReaction(row)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {url ? (
                    <audio src={url} controls playsInline />
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-full"
                      disabled={loadingVoiceId === row.id}
                      onClick={() => void handlePlayVoice(row)}
                    >
                      <Play size={15} fill="currentColor" aria-hidden="true" />
                      <span>{loadingVoiceId === row.id ? 'Decrypting...' : `Play Voice Note (${sec}s)`}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="sheet-danger-zone">
        {!confirmDelete ? (
          <button
            type="button"
            className="danger-link-btn"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
            <span>Delete Clip</span>
          </button>
        ) : (
          <div className="btn-row" style={{ width: '100%' }}>
            <button
              type="button"
              className="btn btn-danger"
              disabled={deleting}
              onClick={() => void handleDeleteClip()}
            >
              {deleting ? 'Deleting...' : 'Confirm Delete'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={deleting}
              onClick={() => setConfirmDelete(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </IosSheet>
  );
}
