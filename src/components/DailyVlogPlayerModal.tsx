import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { motion, useDragControls } from 'motion/react';
import { loadDecryptedMediaBlob } from '../lib/clipsApi';
import { formatError, type ClipRow, type Profile } from '../lib/supabase';
import { formatHourSlot } from '../lib/timeline';
import { Portal } from './Portal';

interface DailyVlogPlayerModalProps {
  dateLabel: string;
  clips: ClipRow[];
  captions: Record<string, string>;
  myProfile: Profile;
  partnerProfile: Profile | null;
  aesKey: CryptoKey;
  onClose: () => void;
}

export function DailyVlogPlayerModal({
  dateLabel,
  clips,
  captions,
  myProfile,
  partnerProfile,
  aesKey,
  onClose,
}: DailyVlogPlayerModalProps) {
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const urlMapRef = useRef<Map<string, string>>(new Map());
  const mountedRef = useRef(true);
  const dragControls = useDragControls();

  const getOrLoadClipUrl = useCallback(
    async (clip: ClipRow): Promise<string> => {
      const cached = urlMapRef.current.get(clip.id);
      if (cached) return cached;

      const { blob } = await loadDecryptedMediaBlob({
        storagePath: clip.storage_path,
        iv: clip.media_iv,
        mimeType: clip.mime_type,
        aesKey,
      });
      const url = URL.createObjectURL(blob);
      if (!mountedRef.current) {
        URL.revokeObjectURL(url);
        return url;
      }
      urlMapRef.current.set(clip.id, url);
      return url;
    },
    [aesKey],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const url of urlMapRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      urlMapRef.current.clear();
    };
  }, []);

  const currentClip = clips[index];

  useEffect(() => {
    if (finished || !currentClip) return;
    let active = true;
    setLoading(true);
    setError(null);
    setProgress(0);
    setPaused(false);
    setNeedsTapToPlay(false);

    getOrLoadClipUrl(currentClip)
      .then((url) => {
        if (!active) return;
        setActiveUrl(url);
        // Pre-decrypt next clip in the background for instant transitions
        const nextClip = clips[index + 1];
        if (nextClip) {
          void getOrLoadClipUrl(nextClip).catch(() => {});
        }
      })
      .catch((err) => {
        if (active) setError(formatError(err, 'Could not play this clip.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [index, finished, currentClip, clips, getOrLoadClipUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeUrl || finished) return;
    el.muted = muted;
    el.play()
      .then(() => {
        setNeedsTapToPlay(false);
        setPaused(false);
      })
      .catch(() => {
        // iOS sometimes blocks autoplay with audio until tapped
        setNeedsTapToPlay(true);
        setPaused(true);
      });
  }, [activeUrl, finished, muted]);

  const handleNext = () => {
    if (index + 1 < clips.length) {
      setIndex((i) => i + 1);
    } else {
      setFinished(true);
    }
  };

  const handlePrev = () => {
    if (finished) {
      setFinished(false);
      setIndex(Math.max(0, clips.length - 1));
      return;
    }
    if (index > 0) {
      setIndex((i) => i - 1);
    }
  };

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

  const handleReplay = () => {
    setFinished(false);
    setIndex(0);
    setProgress(0);
  };

  const posterName = currentClip
    ? currentClip.user_id === myProfile.id
      ? myProfile.display_name
      : partnerProfile?.display_name ?? 'Partner'
    : '';
  const recordedTime = currentClip
    ? new Date(currentClip.recorded_at).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';
  const currentCaption = currentClip ? captions[currentClip.id] : null;

  return (
    <Portal>
      <motion.div
        className="vlog-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Daily vlog playback"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16 }}
      >
        <motion.div
          className="vlog-sheet"
          initial={{ y: 28, opacity: 0.96 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          drag="y"
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 100 || info.velocity.y > 500) onClose();
          }}
        >
          <div
            className="vlog-top"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => dragControls.start(e)}
          >
            <div className="vlog-progress-row">
              {clips.map((c, i) => {
                const widthPct = finished || i < index ? 100 : i === index ? progress * 100 : 0;
                return (
                  <div key={c.id} className="vlog-progress-seg">
                    <div className="vlog-progress-fill" style={{ width: `${widthPct}%` }} />
                  </div>
                );
              })}
            </div>

            <div className="vlog-header-row">
              <div>
                <strong style={{ fontSize: 15, color: '#fff' }}>
                  {finished ? dateLabel : `${posterName} · ${formatHourSlot(currentClip.hour_slot)}`}
                </strong>
                {!finished && (
                  <span
                    style={{
                      display: 'block',
                      fontSize: 12,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'rgba(255,255,255,0.78)',
                    }}
                  >
                    {recordedTime} · {index + 1} / {clips.length}
                  </span>
                )}
              </div>
              <button type="button" className="vlog-close-btn inline-icon" onClick={onClose}>
                <X size={16} strokeWidth={2.2} aria-hidden="true" />
                <span>Done</span>
              </button>
            </div>
          </div>

          <div className="vlog-stage">
            {finished ? (
              <div className="vlog-done-card">
                <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>That&apos;s the day!</h2>
                <p style={{ margin: '0 0 18px', fontSize: 14, color: 'rgba(255,255,255,0.8)' }}>
                  Played all {clips.length} {clips.length === 1 ? 'moment' : 'moments'} from {dateLabel}.
                </p>
                <div className="btn-row" style={{ width: '100%' }}>
                  <button type="button" className="btn btn-primary" onClick={handleReplay}>
                    <RotateCcw size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>Replay Day</span>
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={onClose}>
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <>
                {loading && <div className="vlog-status">Decrypting clip...</div>}
                {error && <div className="vlog-status">{error}</div>}
                {activeUrl && (
                  <video
                    ref={videoRef}
                    src={activeUrl}
                    playsInline
                    muted={muted}
                    className="vlog-video"
                    onTimeUpdate={(e) => {
                      const el = e.currentTarget;
                      if (el.duration > 0) {
                        setProgress(Math.min(1, el.currentTime / el.duration));
                      }
                    }}
                    onEnded={handleNext}
                  />
                )}
                {!loading && !error && (
                  <div className="vlog-tap-zones" aria-hidden="false">
                    <button
                      type="button"
                      className="vlog-tap-zone"
                      aria-label="Previous clip"
                      onClick={handlePrev}
                    />
                    <button
                      type="button"
                      className="vlog-tap-zone"
                      aria-label={paused ? 'Play clip' : 'Pause clip'}
                      onClick={handleTogglePlay}
                    />
                    <button
                      type="button"
                      className="vlog-tap-zone"
                      aria-label="Next clip"
                      onClick={handleNext}
                    />
                  </div>
                )}
                {needsTapToPlay && !loading && (
                  <button
                    type="button"
                    className="vlog-tap-play"
                    onClick={handleTogglePlay}
                  >
                    <Play size={18} fill="currentColor" aria-hidden="true" />
                    <span>Tap to Play</span>
                  </button>
                )}
                {paused && !needsTapToPlay && !loading && !finished && (
                  <button
                    type="button"
                    className="vlog-paused-pill"
                    onClick={handleTogglePlay}
                  >
                    <Play size={15} fill="currentColor" aria-hidden="true" />
                    <span>Paused · Tap to resume</span>
                  </button>
                )}
                {currentCaption && (
                  <div className="vlog-caption-box">{currentCaption}</div>
                )}
              </>
            )}
          </div>

          <div className="vlog-controls">
            <button
              type="button"
              className="vlog-ctrl-btn"
              disabled={!finished && index === 0}
              onClick={handlePrev}
            >
              <SkipBack size={15} strokeWidth={2.2} aria-hidden="true" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              className="vlog-ctrl-btn"
              disabled={finished}
              onClick={handleTogglePlay}
            >
              {paused ? (
                <Play size={15} fill="currentColor" aria-hidden="true" />
              ) : (
                <Pause size={15} fill="currentColor" aria-hidden="true" />
              )}
              <span>{paused ? 'Play' : 'Pause'}</span>
            </button>
            <button
              type="button"
              className="vlog-ctrl-btn"
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? (
                <VolumeX size={15} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Volume2 size={15} strokeWidth={2.2} aria-hidden="true" />
              )}
              <span>{muted ? 'Unmute' : 'Sound'}</span>
            </button>
            <button
              type="button"
              className="vlog-ctrl-btn"
              disabled={finished}
              onClick={handleNext}
            >
              <span>Next</span>
              <SkipForward size={15} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      </motion.div>
    </Portal>
  );
}
