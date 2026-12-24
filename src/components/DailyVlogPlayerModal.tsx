import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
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
  clips: ClipRow[];
  captions: Record<string, string>;
  myProfile: Profile;
  partnerProfile: Profile | null;
  aesKey: CryptoKey;
  onClose: () => void;
}

export function DailyVlogPlayerModal({
  clips,
  captions,
  myProfile,
  partnerProfile,
  aesKey,
  onClose,
}: DailyVlogPlayerModalProps) {
  const [index, setIndex] = useState(0);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [nextUrl, setNextUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const urlMapRef = useRef<Map<string, string>>(new Map());
  const inFlightRef = useRef<Map<string, Promise<string>>>(new Map());
  const mountedRef = useRef(true);
  const dragControls = useDragControls();

  const getOrLoadClipUrl = useCallback(
    async (clip: ClipRow): Promise<string> => {
      const cached = urlMapRef.current.get(clip.id);
      if (cached) return cached;

      const existingPromise = inFlightRef.current.get(clip.id);
      if (existingPromise) return existingPromise;

      const promise = loadDecryptedMediaBlob({
        storagePath: clip.storage_path,
        iv: clip.media_iv,
        mimeType: clip.mime_type,
        aesKey,
      })
        .then(({ blob }) => {
          const url = URL.createObjectURL(blob);
          if (!mountedRef.current) {
            URL.revokeObjectURL(url);
            return url;
          }
          urlMapRef.current.set(clip.id, url);
          return url;
        })
        .finally(() => {
          inFlightRef.current.delete(clip.id);
        });

      inFlightRef.current.set(clip.id, promise);
      return promise;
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
      inFlightRef.current.clear();
    };
  }, []);

  const currentClip = clips[index];

  useEffect(() => {
    if (!currentClip) return;
    let active = true;
    setError(null);
    setProgress(0);
    setPaused(false);
    setNeedsTapToPlay(false);

    // Show immediately with zero loading flash if already decrypted
    const readyUrl = urlMapRef.current.get(currentClip.id);
    if (readyUrl) {
      setActiveUrl(readyUrl);
      setLoading(false);
    } else {
      setLoading(true);
      getOrLoadClipUrl(currentClip)
        .then((url) => {
          if (!active) return;
          setActiveUrl(url);
          setLoading(false);
        })
        .catch((err) => {
          if (!active) return;
          setError(formatError(err, 'Could not play this clip.'));
          setLoading(false);
        });
    }

    // Pre-decrypt the next 3 clips in parallel immediately
    const upcoming = clips.slice(index + 1, index + 4);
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

    for (const clip of upcoming.slice(1)) {
      void getOrLoadClipUrl(clip).catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [index, currentClip, clips, getOrLoadClipUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeUrl) return;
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
  }, [activeUrl, muted]);

  const handleNext = () => {
    if (index + 1 < clips.length) {
      setIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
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
                const widthPct = i < index ? 100 : i === index ? progress * 100 : 0;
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
                  {currentClip ? `${posterName} · ${formatHourSlot(currentClip.hour_slot)}` : ''}
                </strong>
                {currentClip && (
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
            {loading && <div className="vlog-status">Decrypting clip...</div>}
            {error && <div className="vlog-status">{error}</div>}
            {activeUrl && (
              <video
                ref={videoRef}
                src={activeUrl}
                preload="auto"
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
            {nextUrl && nextUrl !== activeUrl && (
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
                  aria-label={index + 1 < clips.length ? 'Next clip' : 'Close vlog'}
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
            {paused && !needsTapToPlay && !loading && (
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
          </div>

          <div className="vlog-controls">
            <button
              type="button"
              className="vlog-ctrl-btn"
              disabled={index === 0}
              onClick={handlePrev}
            >
              <SkipBack size={15} strokeWidth={2.2} aria-hidden="true" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              className="vlog-ctrl-btn"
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
