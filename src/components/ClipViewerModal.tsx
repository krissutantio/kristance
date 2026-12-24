import { useEffect, useRef, useState } from 'react';
import {
  deleteClipAndMedia,
  deleteReaction,
  loadDecryptedMediaBlob,
  sendEmojiReaction,
  sendVoiceReaction,
} from '../lib/clipsApi';
import {
  fileExtensionForMime,
  formatBytes,
  pickSupportedAudioMimeType,
  saveBlobToDevice,
} from '../lib/media';
import { formatError, type ClipReactionRow, type ClipRow, type Profile } from '../lib/supabase';
import { notifyPartnerActivity } from '../lib/pushApi';
import { daysUntilExpiry, formatHourSlot } from '../lib/timeline';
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
    <Portal>
      <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="View clip">
        <div className="sheet-shell">
          <header className="ios-topbar">
            <button type="button" className="icon-btn" onClick={onClose}>
              ‹ Back
            </button>
            <div style={{ flex: '1 1 auto', minWidth: 0, textAlign: 'right' }}>
              <h2 className="ios-topbar-title" style={{ fontSize: 17 }}>
                {posterName} · {formatHourSlot(clip.hour_slot)}
              </h2>
              <p className="ios-topbar-sub">
                {recordedTime} · {formatBytes(clip.size_bytes)} · {daysLeft}d left
                {fromCache ? ' · cached' : ''}
              </p>
            </div>
          </header>

        <div className="ios-content">
          {error && <div className="notice notice-danger">{error}</div>}
          {statusMsg && <div className="notice notice-sage">{statusMsg}</div>}

          <div className="video-frame">
            {loadingVideo && (
              <div className="video-loading-overlay">Decrypting clip...</div>
            )}
            {videoUrl && <video src={videoUrl} controls playsInline autoPlay />}
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!videoBlob}
              onClick={() => void handleSave()}
            >
              Save to iPhone
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ color: 'var(--danger)' }}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleting}
                onClick={() => void handleDeleteClip()}
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            )}
          </div>

          {captionText && (
            <div className="card" style={{ padding: '12px 14px' }}>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.4 }}>{captionText}</p>
            </div>
          )}

          <section className="card" style={{ gap: 10 }}>
            <h3 className="card-title" style={{ fontSize: 15 }}>React</h3>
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

            {emojiReactions.length > 0 && (
              <div className="reaction-chips">
                {emojiReactions.map(({ row, emoji }) => {
                  const isMine = row.user_id === myProfile.id;
                  const who = isMine ? 'You' : partnerProfile?.display_name ?? 'Partner';
                  return (
                    <button
                      key={row.id}
                      type="button"
                      className={`reaction-chip ${isMine ? 'mine' : ''}`}
                      title={isMine ? 'Tap to remove' : who}
                      onClick={() => {
                        if (isMine) void handleRemoveReaction(row);
                      }}
                    >
                      <span>{emoji ?? '🔒'}</span>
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
                Stop &amp; Send Voice Note ({(voiceElapsedMs / 1000).toFixed(1)}s / 15s)
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-full"
                disabled={sendingVoice}
                onClick={() => void startVoiceRecording()}
              >
                {sendingVoice ? 'Encrypting voice note...' : 'Record Voice Note Reaction'}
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
                          {loadingVoiceId === row.id ? 'Decrypting...' : `Play Voice Note (${sec}s)`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
    </Portal>
  );
}
