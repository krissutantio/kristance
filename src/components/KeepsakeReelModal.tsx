import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Film,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { fetchClipsInDateRange, loadDecryptedMediaBlob } from '../lib/clipsApi';
import { fireCozyConfetti } from '../lib/confetti';
import { playCozyChime } from '../lib/cozyAudio';
import { decryptText } from '../lib/crypto';
import {
  MAX_REEL_CLIPS,
  buildReelFilename,
  computePresetDateRange,
  computeReelStats,
  filterAndSortReelClips,
  formatReelDateRange,
  type ReelRangePreset,
} from '../lib/keepsakeReel';
import {
  fileExtensionForMime,
  pickSupportedVideoMimeType,
  saveBlobToDevice,
} from '../lib/media';
import { formatError, type ClipRow, type Couple, type Profile } from '../lib/supabase';
import { useLiveCoupleDate, useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';

interface KeepsakeReelModalProps {
  couple: Couple;
  profile: Profile;
  partner: Profile | null;
  aesKey: CryptoKey;
  defaultTitle?: string;
  onClose: () => void;
}

const REEL_W = 480;
const REEL_H = 640;
const TITLE_CARD_MS = 2000;

function readPaletteColor(varName: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return val || fallback;
}

function drawCoverVideo(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number) {
  const vw = video.videoWidth || w;
  const vh = video.videoHeight || h;
  const scale = Math.max(w / vw, h / vh);
  const sw = vw * scale;
  const sh = vh * scale;
  const dx = (w - sw) / 2;
  const dy = (h - sh) / 2;
  ctx.drawImage(video, dx, dy, sw, sh);
}

function drawTitleCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: { title: string; dateRange: string; names: string; bg: string; text: string; muted: string; accent: string },
) {
  ctx.fillStyle = opts.bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle top/bottom frame
  ctx.strokeStyle = opts.accent;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.25;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.globalAlpha = 1;

  ctx.fillStyle = opts.accent;
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KRISTANCE KEEPSAKE REEL', w / 2, h / 2 - 58);

  ctx.fillStyle = opts.text;
  ctx.font = '700 32px Georgia, serif';
  ctx.fillText(opts.title.slice(0, 28), w / 2, h / 2 - 10);

  ctx.fillStyle = opts.muted;
  ctx.font = '500 17px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(opts.dateRange, w / 2, h / 2 + 28);

  ctx.fillStyle = opts.accent;
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(opts.names, w / 2, h / 2 + 64);
}

function drawClipOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: { author: string; date: string; caption?: string },
) {
  const grad = ctx.createLinearGradient(0, h - 150, 0, h);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.68)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - 150, w, 150);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${opts.author} · ${opts.date}`, 20, h - (opts.caption ? 48 : 26));

  if (opts.caption) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '400 14px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(opts.caption.slice(0, 48), 20, h - 24);
  }
}

function supportsCanvasExport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  );
}

export function KeepsakeReelModal({
  couple,
  profile,
  partner,
  aesKey,
  defaultTitle,
  onClose,
}: KeepsakeReelModalProps) {
  const liveMyTz = useLiveDeviceTimezone();
  const todayDate = useLiveCoupleDate(liveMyTz, partner?.timezone);
  const partnerName = partner?.display_name ?? 'Partner';

  const initialRange = useMemo(() => computePresetDateRange('7d', todayDate), [todayDate]);
  const [title, setTitle] = useState(defaultTitle?.trim() || 'Our Moments Together');
  const [preset, setPreset] = useState<ReelRangePreset>('7d');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);

  const [clips, setClips] = useState<ClipRow[]>([]);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Preview state
  const [mode, setMode] = useState<'build' | 'preview'>('build');
  const [previewIdx, setPreviewIdx] = useState(-1); // -1 = title card
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewPaused, setPreviewPaused] = useState(false);
  const [previewMuted, setPreviewMuted] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  // Export state
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const cancelExportRef = useRef(false);

  const canExport = useMemo(() => supportsCanvasExport(), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void fetchClipsInDateRange(couple.id, startDate, endDate)
      .then(async (rows) => {
        if (!active) return;
        const sorted = filterAndSortReelClips(rows, startDate, endDate, MAX_REEL_CLIPS);
        setClips(sorted);
        setSelectedIds(new Set(sorted.map((c) => c.id)));

        const capEntries = await Promise.all(
          sorted.map(async (clip) => {
            if (!clip.caption_ciphertext || !clip.caption_iv) return [clip.id, ''] as const;
            try {
              const text = await decryptText(aesKey, {
                ciphertext: clip.caption_ciphertext,
                iv: clip.caption_iv,
              });
              return [clip.id, text] as const;
            } catch {
              return [clip.id, ''] as const;
            }
          }),
        );
        if (!active) return;
        const nextCaps: Record<string, string> = {};
        for (const [id, text] of capEntries) {
          if (text) nextCaps[id] = text;
        }
        setCaptions(nextCaps);
      })
      .catch((err) => {
        if (active) setError(formatError(err, 'Could not load clips for this date range.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [couple.id, startDate, endDate, aesKey]);

  const selectedClips = useMemo(
    () => clips.filter((c) => selectedIds.has(c.id)),
    [clips, selectedIds],
  );

  const stats = useMemo(
    () => computeReelStats(selectedClips, profile.id),
    [selectedClips, profile.id],
  );

  const dateRangeLabel = useMemo(
    () => formatReelDateRange(startDate, endDate),
    [startDate, endDate],
  );

  const applyPreset = (nextPreset: ReelRangePreset) => {
    setPreset(nextPreset);
    if (nextPreset === 'custom') return;
    const range = computePresetDateRange(nextPreset, todayDate);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const toggleClip = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Preview playback lifecycle
  useEffect(() => {
    if (mode !== 'preview') {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      return;
    }

    if (previewIdx === -1) {
      if (previewPaused) return;
      const t = window.setTimeout(() => {
        setPreviewIdx(selectedClips.length > 0 ? 0 : -1);
      }, TITLE_CARD_MS);
      return () => window.clearTimeout(t);
    }

    const activeClip = selectedClips[previewIdx];
    if (!activeClip) {
      setMode('build');
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    void loadDecryptedMediaBlob({
      storagePath: activeClip.storage_path,
      iv: activeClip.media_iv,
      mimeType: activeClip.mime_type || 'video/mp4',
      aesKey,
    })
      .then(({ blob }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) {
          if (previewIdx + 1 < selectedClips.length) setPreviewIdx(previewIdx + 1);
          else setMode('build');
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mode, previewIdx, previewPaused, selectedClips, aesKey]);

  const handleExport = useCallback(async () => {
    if (selectedClips.length === 0 || exporting) return;
    if (!canExport) {
      setExportNotice('This browser does not support video stitching — use Preview Reel to watch it live.');
      return;
    }

    cancelExportRef.current = false;
    setExporting(true);
    setExportProgress(2);
    setExportStatus('Preparing canvas...');
    setExportNotice(null);

    const canvas = document.createElement('canvas');
    canvas.width = REEL_W;
    canvas.height = REEL_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setExporting(false);
      setExportNotice('Could not initialize video canvas on this device.');
      return;
    }

    const stream = canvas.captureStream(24);
    let audioCtx: AudioContext | null = null;
    let audioDest: MediaStreamAudioDestinationNode | null = null;
    try {
      audioCtx = new AudioContext();
      audioDest = audioCtx.createMediaStreamDestination();
      const audioTrack = audioDest.stream.getAudioTracks()[0];
      if (audioTrack) stream.addTrack(audioTrack);
    } catch {
      audioCtx = null;
      audioDest = null;
    }

    const mimeType = pickSupportedVideoMimeType();
    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_400_000 })
        : new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close().catch(() => {});
      setExporting(false);
      setExportNotice('Video export is unavailable on this browser — try Preview Reel.');
      return;
    }

    const recorderDone = new Promise<Blob>((resolve) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType || recorder.mimeType || 'video/mp4' }));
      };
    });

    const bg = readPaletteColor('--bg', '#14100E');
    const textCol = readPaletteColor('--text', '#F8F2EC');
    const mutedCol = readPaletteColor('--text-muted', '#B8A89A');
    const accentCol = readPaletteColor('--primary', '#D66E63');
    const names = `${profile.display_name} & ${partnerName}`;

    const tempUrls: string[] = [];
    try {
      recorder.start(200);

      // 1. Render Title Card (2.0s)
      setExportStatus('Rendering title card...');
      const titleStart = performance.now();
      while (performance.now() - titleStart < TITLE_CARD_MS) {
        if (cancelExportRef.current) break;
        drawTitleCard(ctx, REEL_W, REEL_H, {
          title: title.trim() || 'Our Moments Together',
          dateRange: dateRangeLabel,
          names,
          bg,
          text: textCol,
          muted: mutedCol,
          accent: accentCol,
        });
        await new Promise((r) => window.requestAnimationFrame(r));
      }

      // 2. Render each selected clip sequentially
      for (let i = 0; i < selectedClips.length; i += 1) {
        if (cancelExportRef.current) break;
        const clip = selectedClips[i];
        setExportStatus(`Stitching clip ${i + 1} of ${selectedClips.length}...`);
        setExportProgress(Math.round(8 + (i / selectedClips.length) * 88));

        const { blob } = await loadDecryptedMediaBlob({
          storagePath: clip.storage_path,
          iv: clip.media_iv,
          mimeType: clip.mime_type || 'video/mp4',
          aesKey,
        });
        const objUrl = URL.createObjectURL(blob);
        tempUrls.push(objUrl);

        const video = document.createElement('video');
        video.src = objUrl;
        video.playsInline = true;
        video.muted = !audioCtx || !audioDest;
        video.crossOrigin = 'anonymous';

        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(resolve, 6000);
          video.onloadeddata = () => {
            window.clearTimeout(timeout);
            resolve();
          };
          video.onerror = () => {
            window.clearTimeout(timeout);
            resolve();
          };
        });

        let srcNode: MediaElementAudioSourceNode | null = null;
        if (audioCtx && audioDest) {
          try {
            if (audioCtx.state === 'suspended') await audioCtx.resume();
            srcNode = audioCtx.createMediaElementSource(video);
            srcNode.connect(audioDest);
          } catch {
            video.muted = true;
          }
        }

        const author = clip.user_id === profile.id ? profile.display_name : partnerName;
        const caption = captions[clip.id];
        await new Promise<void>((resolve) => {
          let finished = false;
          const finish = () => {
            if (finished) return;
            finished = true;
            resolve();
          };
          const maxMs = Math.max(2500, Math.min(12_000, (clip.duration_ms || 3500) + 1500));
          const guard = window.setTimeout(finish, maxMs);
          video.onended = () => {
            window.clearTimeout(guard);
            finish();
          };
          video.onerror = () => {
            window.clearTimeout(guard);
            finish();
          };

          const drawFrame = () => {
            if (finished || cancelExportRef.current) {
              window.clearTimeout(guard);
              finish();
              return;
            }
            if (video.readyState >= 2) {
              drawCoverVideo(ctx, video, REEL_W, REEL_H);
              drawClipOverlay(ctx, REEL_W, REEL_H, {
                author,
                date: clip.local_date,
                caption,
              });
            }
            window.requestAnimationFrame(drawFrame);
          };

          video
            .play()
            .then(() => drawFrame())
            .catch(() => {
              window.clearTimeout(guard);
              finish();
            });
        });

        video.pause();
        if (srcNode) {
          try {
            srcNode.disconnect();
          } catch {
            // Ignore
          }
        }
      }

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      const outBlob = await recorderDone;

      if (!cancelExportRef.current && outBlob.size > 0) {
        setExportProgress(100);
        setExportStatus('Ready to save!');
        const ext = fileExtensionForMime(outBlob.type || mimeType, 'mp4');
        const filename = buildReelFilename(title, startDate, ext);
        const result = await saveBlobToDevice(outBlob, filename);
        if (result !== 'cancelled') {
          playCozyChime();
          fireCozyConfetti();
          setExportNotice(
            result === 'shared'
              ? 'Saved keepsake reel!'
              : 'Downloaded keepsake reel!',
          );
        }
      }
    } catch (err) {
      if (!cancelExportRef.current) {
        setExportNotice(formatError(err, 'Could not finish exporting the reel. Try fewer clips or Preview Reel.'));
      }
    } finally {
      tempUrls.forEach((u) => URL.revokeObjectURL(u));
      stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close().catch(() => {});
      setExporting(false);
    }
  }, [
    selectedClips,
    exporting,
    canExport,
    profile.display_name,
    profile.id,
    partnerName,
    title,
    dateRangeLabel,
    aesKey,
    captions,
    startDate,
  ]);

  const activePreviewClip = mode === 'preview' && previewIdx >= 0 ? selectedClips[previewIdx] : null;

  return (
    <IosSheet
      ariaLabel="Keepsake visit video reel"
      onClose={() => {
        cancelExportRef.current = true;
        onClose();
      }}
      dismissible={!exporting}
      header={
        <ModalHeader
          title={mode === 'preview' ? 'Preview Reel' : 'Keepsake Reel'}
          subtitle={mode === 'preview' ? dateRangeLabel : 'Stitched privately on your iPhone'}
          leftLabel={mode === 'preview' ? 'Back' : 'Close'}
          leftIcon={mode === 'preview' ? 'back' : 'close'}
          leftDisabled={exporting}
          onLeftClick={() => {
            if (mode === 'preview') {
              setMode('build');
              setPreviewIdx(-1);
            } else {
              cancelExportRef.current = true;
              onClose();
            }
          }}
        />
      }
    >
      {mode === 'preview' ? (
        <div className="reel-preview-wrap">
          <div className="reel-preview-stage">
            {previewIdx === -1 ? (
              <div className="reel-title-card">
                <span className="reel-title-eyebrow">Kristance Keepsake Reel</span>
                <h3 className="reel-title-heading">{title.trim() || 'Our Moments Together'}</h3>
                <p className="reel-title-dates">{dateRangeLabel}</p>
                <p className="reel-title-names">
                  {profile.display_name} &amp; {partnerName}
                </p>
              </div>
            ) : previewUrl && activePreviewClip ? (
              <>
                <video
                  ref={previewVideoRef}
                  src={previewUrl}
                  className="reel-preview-video"
                  playsInline
                  autoPlay
                  muted={previewMuted}
                  onEnded={() => {
                    if (previewIdx + 1 < selectedClips.length) setPreviewIdx(previewIdx + 1);
                    else setMode('build');
                  }}
                />
                <div className="reel-preview-overlay">
                  <strong>
                    {activePreviewClip.user_id === profile.id ? profile.display_name : partnerName} · {activePreviewClip.local_date}
                  </strong>
                  {captions[activePreviewClip.id] && <span>{captions[activePreviewClip.id]}</span>}
                </div>
              </>
            ) : (
              <div className="map-photo-skeleton" />
            )}
          </div>

          <div className="reel-progress-track" aria-label="Reel progress">
            <div
              className="reel-progress-fill"
              style={{
                width: `${selectedClips.length > 0 ? Math.max(5, ((previewIdx + 1) / selectedClips.length) * 100) : 100}%`,
              }}
            />
          </div>

          <div className="reel-preview-controls">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous clip"
              onClick={() => setPreviewIdx((i) => Math.max(-1, i - 1))}
            >
              <SkipBack size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn btn-primary"
              aria-label={previewPaused ? 'Play preview' : 'Pause preview'}
              onClick={() => {
                const nextPaused = !previewPaused;
                setPreviewPaused(nextPaused);
                const el = previewVideoRef.current;
                if (el) {
                  if (nextPaused) el.pause();
                  else void el.play().catch(() => {});
                }
              }}
            >
              {previewPaused ? <Play size={16} strokeWidth={2.3} /> : <Pause size={16} strokeWidth={2.3} />}
              <span>{previewPaused ? 'Play' : 'Pause'}</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next clip"
              onClick={() => {
                if (previewIdx + 1 < selectedClips.length) setPreviewIdx(previewIdx + 1);
                else setMode('build');
              }}
            >
              <SkipForward size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={previewMuted ? 'Unmute preview' : 'Mute preview'}
              onClick={() => setPreviewMuted((m) => !m)}
            >
              {previewMuted ? <VolumeX size={18} strokeWidth={2.2} /> : <Volume2 size={18} strokeWidth={2.2} />}
            </button>
          </div>
        </div>
      ) : (
        <div className="reel-builder">
          {error && (
            <div className="notice notice-danger" role="alert">
              {error}
            </div>
          )}
          {exportNotice && (
            <div className="notice notice-sage" role="status">
              {exportNotice}
            </div>
          )}

          <label className="field-label">
            Reel Title
            <input
              type="text"
              className="text-input-plain"
              maxLength={48}
              placeholder="Our Weekend Together"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <div className="memories-filter-pills" role="group" aria-label="Date range presets">
            {(
              [
                { id: '7d', label: 'Last 7d' },
                { id: '14d', label: 'Last 14d' },
                { id: '30d', label: 'Last 30d' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`memories-chip ${preset === opt.id ? 'active' : ''}`}
                onClick={() => applyPreset(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="reel-date-grid">
              <label className="field-label">
                Start
                <input
                  type="date"
                  className="text-input-plain"
                  value={startDate}
                  max={todayDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </label>
              <label className="field-label">
                End
                <input
                  type="date"
                  className="text-input-plain"
                  value={endDate}
                  max={todayDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="reel-summary-pill">
            <Film size={15} strokeWidth={2.1} aria-hidden="true" />
            <span>
              {loading
                ? 'Loading clips...'
                : `${stats.count} ${stats.count === 1 ? 'clip' : 'clips'} · ~${stats.totalDurationSec}s · ${stats.uniqueDays} ${stats.uniqueDays === 1 ? 'day' : 'days'}`}
            </span>
          </div>

          {exporting && (
            <div className="reel-export-card" role="status">
              <div className="reel-export-head">
                <span>{exportStatus}</span>
                <strong>{exportProgress}%</strong>
              </div>
              <div className="reel-progress-track">
                <div className="reel-progress-fill" style={{ width: `${exportProgress}%` }} />
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  cancelExportRef.current = true;
                }}
              >
                Cancel Export
              </button>
            </div>
          )}

          <div className="reel-actions-row">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={selectedClips.length === 0 || exporting}
              onClick={() => {
                setPreviewPaused(false);
                setPreviewIdx(-1);
                setMode('preview');
              }}
            >
              <Play size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>Preview Reel</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={selectedClips.length === 0 || exporting || !canExport}
              onClick={() => void handleExport()}
            >
              <Download size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>Save Video</span>
            </button>
          </div>

          {!canExport && (
            <p className="helper-text" style={{ textAlign: 'center' }}>
              Video stitching isn&apos;t supported in this browser — tap Preview Reel to watch it live.
            </p>
          )}

          {!loading && clips.length === 0 ? (
            <p className="helper-text" style={{ textAlign: 'center', padding: '16px 0' }}>
              No clips recorded in {dateRangeLabel}. Try expanding your date range!
            </p>
          ) : (
            <div className="reel-clip-list">
              {clips.map((clip) => {
                const checked = selectedIds.has(clip.id);
                const author = clip.user_id === profile.id ? 'You' : partnerName;
                const durSec = Math.max(1, Math.round((clip.duration_ms || 3000) / 1000));
                return (
                  <button
                    key={clip.id}
                    type="button"
                    className={`reel-clip-row ${checked ? 'checked' : ''}`}
                    onClick={() => toggleClip(clip.id)}
                  >
                    <span className={`todo-check ${checked ? 'checked' : ''}`} aria-hidden="true">
                      {checked && <Check size={13} strokeWidth={3} />}
                    </span>
                    <span className="reel-clip-body">
                      <span className="reel-clip-title">
                        {author} · {clip.local_date}
                      </span>
                      <span className="reel-clip-meta">
                        {durSec}s{captions[clip.id] ? ` · ${captions[clip.id]}` : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </IosSheet>
  );
}
