import { useCallback, useEffect, useRef, useState } from 'react';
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
      <div className="vlog-backdrop" role="dialog" aria-modal="true" aria-label="Daily vlog playback">
        <div className="vlog-sheet">
          <div className="vlog-top">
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
                  <span style={{ display: 'block', fontSize: 12, color: 'rgba(255,255,255,0.78)' }}>
                    {recordedTime} · {index + 1} / {clips.length}
                  </span>
                )}
              </div>
              <button type="button" className="vlog-close-btn" onClick={onClose}>
                Done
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
                    Replay Day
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
                    onClick={handleTogglePlay}
                    onTimeUpdate={(e) => {
                      const el = e.currentTarget;
                      if (el.duration > 0) {
                        setProgress(Math.min(1, el.currentTime / el.duration));
                      }
                    }}
                    onEnded={handleNext}
                  />
                )}
                {needsTapToPlay && !loading && (
                  <button
                    type="button"
                    className="vlog-tap-play"
                    onClick={handleTogglePlay}
                  >
                    ▶ Tap to Play
                  </button>
                )}
                {paused && !needsTapToPlay && !loading && !finished && (
                  <button
                    type="button"
                    className="vlog-paused-pill"
                    onClick={handleTogglePlay}
                  >
                    ▶ Paused · Tap to resume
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
              ⏮ Prev
            </button>
            <button
              type="button"
              className="vlog-ctrl-btn"
              disabled={finished}
              onClick={handleTogglePlay}
            >
              {paused ? '▶ Play' : '⏸ Pause'}
            </button>
            <button
              type="button"
              className="vlog-ctrl-btn"
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? '🔇 Unmute' : '🔊 Sound'}
            </button>
            <button
              type="button"
              className="vlog-ctrl-btn"
              disabled={finished}
              onClick={handleNext}
            >
              Next ⏭
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
