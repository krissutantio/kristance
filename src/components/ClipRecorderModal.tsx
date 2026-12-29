import { useEffect, useRef, useState, type Touch as ReactTouch, type TouchEvent as ReactTouchEvent } from 'react';
import { RefreshCw, RotateCcw, Send, Zap, ZapOff } from 'lucide-react';
import {
  DIGITAL_ZOOM_STEP,
  MAX_DIGITAL_ZOOM,
  buildZoomPresets,
  clampZoom,
  computeDigitalCropRect,
  computePinchZoom,
  formatZoomLabel,
  getActivePresetIndex,
  resolveCameraZoomBounds,
  snapZoomToStep,
  type CameraZoomBounds,
} from '../lib/cameraZoom';
import { uploadEncryptedClip } from '../lib/clipsApi';
import { playCozyShutter } from '../lib/cozyAudio';
import { VIDEO_PRESETS, formatBytes, pickSupportedVideoMimeType } from '../lib/media';
import { formatError, type ClipRow } from '../lib/supabase';
import { formatHourSlot } from '../lib/timeline';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';

interface ClipRecorderModalProps {
  coupleId: string;
  userId: string;
  aesKey: CryptoKey;
  localDate: string;
  hourSlot: number;
  onUploaded: (clip: ClipRow) => void;
  onClose: () => void;
}

interface CameraTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  zoom?: { min?: number; max?: number; step?: number };
}

interface CameraTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  zoom?: number;
}

interface CameraTrackSettings extends MediaTrackSettings {
  zoom?: number;
}

const DEFAULT_DIGITAL_ZOOM_BOUNDS: CameraZoomBounds = {
  mode: 'digital',
  min: 1,
  max: MAX_DIGITAL_ZOOM,
  step: DIGITAL_ZOOM_STEP,
  initial: 1,
};

function getTouchDistance(t1: ReactTouch, t2: ReactTouch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

const MAX_DURATION_MS = 4000;
const SOFT_MIN_SEC = 1.5;

async function applyRearTorch(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  const track = stream?.getVideoTracks?.()[0];
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    const caps =
      typeof track.getCapabilities === 'function'
        ? (track.getCapabilities() as CameraTrackCapabilities)
        : null;
    if (caps && caps.torch === false) return false;
    await track.applyConstraints({
      advanced: [{ torch: enabled } as CameraTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export function ClipRecorderModal({
  coupleId,
  userId,
  aesKey,
  localDate,
  hourSlot,
  onUploaded,
  onClose,
}: ClipRecorderModalProps) {
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [flashOn, setFlashOn] = useState(false);
  const [flashHint, setFlashHint] = useState<string | null>(null);
  const [zoomBounds, setZoomBounds] = useState<CameraZoomBounds>(DEFAULT_DIGITAL_ZOOM_BOUNDS);
  const [zoom, setZoom] = useState(1);
  const [isPinching, setIsPinching] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState('video/mp4');
  const [recordedDurationMs, setRecordedDurationMs] = useState(0);

  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mirrorCleanupRef = useRef<(() => void) | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const recordedUrlRef = useRef<string | null>(null);
  const flashOnRef = useRef(false);
  const zoomRef = useRef(1);
  const zoomBoundsRef = useRef<CameraZoomBounds>(DEFAULT_DIGITAL_ZOOM_BOUNDS);
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const zoomApplyInFlightRef = useRef(false);
  const zoomPendingValueRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    recordedUrlRef.current = recordedUrl;
  }, [recordedUrl]);

  useEffect(() => {
    flashOnRef.current = flashOn;
  }, [flashOn]);

  const clearTimers = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
  };

  const stopMirrorPipeline = () => {
    if (mirrorCleanupRef.current) {
      mirrorCleanupRef.current();
      mirrorCleanupRef.current = null;
    }
  };

  const stopTracks = () => {
    if (streamRef.current) {
      if (flashOnRef.current) {
        void applyRearTorch(streamRef.current, false);
      }
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (previewRef.current) {
      previewRef.current.srcObject = null;
    }
  };

  const drainHardwareZoom = async () => {
    if (zoomApplyInFlightRef.current) return;
    zoomApplyInFlightRef.current = true;
    try {
      while (zoomPendingValueRef.current !== null && mountedRef.current) {
        const nextVal = zoomPendingValueRef.current;
        zoomPendingValueRef.current = null;
        const track = streamRef.current?.getVideoTracks?.()[0];
        const bounds = zoomBoundsRef.current;
        if (!track || typeof track.applyConstraints !== 'function' || bounds.mode !== 'hardware') {
          break;
        }
        const snapped = snapZoomToStep(nextVal, bounds.min, bounds.max, bounds.step);
        try {
          await track.applyConstraints({
            advanced: [{ zoom: snapped } as CameraTrackConstraintSet],
          });
        } catch {
          zoomBoundsRef.current = DEFAULT_DIGITAL_ZOOM_BOUNDS;
          const clampedDigital = clampZoom(
            zoomRef.current,
            DEFAULT_DIGITAL_ZOOM_BOUNDS.min,
            DEFAULT_DIGITAL_ZOOM_BOUNDS.max,
          );
          zoomRef.current = clampedDigital;
          if (mountedRef.current) {
            setZoomBounds(DEFAULT_DIGITAL_ZOOM_BOUNDS);
            setZoom(clampedDigital);
          }
          break;
        }
      }
    } finally {
      zoomApplyInFlightRef.current = false;
    }
  };

  const applyCameraZoom = (targetZoom: number) => {
    const bounds = zoomBoundsRef.current;
    const clamped = clampZoom(targetZoom, bounds.min, bounds.max);
    zoomRef.current = clamped;
    setZoom(clamped);

    if (bounds.mode === 'hardware') {
      zoomPendingValueRef.current = clamped;
      void drainHardwareZoom();
    }
  };

  const handleViewfinderTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (!cameraReady || e.touches.length !== 2) return;
    const dist = getTouchDistance(e.touches[0], e.touches[1]);
    if (dist > 4) {
      pinchRef.current = { startDist: dist, startZoom: zoomRef.current };
      setIsPinching(true);
    }
  };

  const handleViewfinderTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (!pinchRef.current || e.touches.length !== 2) return;
    e.stopPropagation();
    const dist = getTouchDistance(e.touches[0], e.touches[1]);
    const bounds = zoomBoundsRef.current;
    const next = computePinchZoom(
      pinchRef.current.startZoom,
      pinchRef.current.startDist,
      dist,
      bounds.min,
      bounds.max,
    );
    applyCameraZoom(next);
  };

  const handleViewfinderTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2 && pinchRef.current) {
      pinchRef.current = null;
      setIsPinching(false);
    }
  };

  const openCamera = async (nextFacing: 'user' | 'environment') => {
    setError(null);
    setFlashHint(null);
    setCameraReady(false);
    pinchRef.current = null;
    setIsPinching(false);
    zoomPendingValueRef.current = null;
    clearTimers();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    stopTracks();

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is unavailable in this view.');
      return;
    }

    const preset = VIDEO_PRESETS.balanced;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: nextFacing,
          width: { ideal: preset.width },
          height: { ideal: preset.height },
          frameRate: { ideal: preset.frameRate, max: preset.frameRate },
        },
        audio: true,
      });
      if (!mountedRef.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      const track = stream.getVideoTracks?.()[0];
      const caps =
        track && typeof track.getCapabilities === 'function'
          ? (track.getCapabilities() as CameraTrackCapabilities)
          : null;
      const settings =
        track && typeof track.getSettings === 'function'
          ? (track.getSettings() as CameraTrackSettings)
          : null;
      const nextBounds = resolveCameraZoomBounds(caps?.zoom, settings?.zoom);
      zoomBoundsRef.current = nextBounds;
      zoomRef.current = nextBounds.initial;
      setZoomBounds(nextBounds);
      setZoom(nextBounds.initial);

      streamRef.current = stream;
      setFacingMode(nextFacing);
      setCameraReady(true);
      requestAnimationFrame(() => {
        const el = previewRef.current;
        if (el) {
          el.srcObject = stream;
          el.muted = true; // Imperative mute for reliable iOS Safari live preview
          void el.play().catch(() => {});
        }
      });
    } catch (err) {
      setError(formatError(err, 'Could not open camera or microphone.'));
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    void openCamera('user');
    return () => {
      mountedRef.current = false;
      clearTimers();
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopMirrorPipeline();
      stopTracks();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearRecording = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordedDurationMs(0);
    setElapsedMs(0);
  };

  const stopRecording = () => {
    clearTimers();
    const rec = recorderRef.current;
    if (rec && rec.state === 'recording') {
      rec.stop();
    }
  };

  const startRecording = () => {
    setError(null);
    if (!streamRef.current) {
      setError('Camera is not ready yet.');
      return;
    }
    if (typeof window.MediaRecorder === 'undefined') {
      setError('Video recording is not supported on this device.');
      return;
    }

    const preset = VIDEO_PRESETS.balanced;
    const pickedMime = pickSupportedVideoMimeType();
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: preset.videoBitsPerSecond,
      audioBitsPerSecond: preset.audioBitsPerSecond,
    };
    if (pickedMime) {
      options.mimeType = pickedMime;
    }

    // Bake horizontal mirroring (front camera) and live digital zoom into recorded MP4s so the saved video matches the preview 1:1
    stopMirrorPipeline();
    let recordStream: MediaStream = streamRef.current;
    const videoEl = previewRef.current;
    if (
      (facingMode === 'user' || zoomBoundsRef.current.mode === 'digital') &&
      videoEl &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0 &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function'
    ) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = videoEl.videoWidth;
        canvas.height = videoEl.videoHeight;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          let active = true;
          let rafId = 0;
          const drawFrame = () => {
            const z = zoomBoundsRef.current.mode === 'digital' ? Math.max(1, zoomRef.current) : 1;
            const rect = computeDigitalCropRect(videoEl.videoWidth, videoEl.videoHeight, z);
            if (facingMode === 'user') {
              ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
            } else {
              ctx.setTransform(1, 0, 0, 1, 0, 0);
            }
            ctx.drawImage(videoEl, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, canvas.width, canvas.height);
          };
          drawFrame();
          const tick = () => {
            if (!active) return;
            drawFrame();
            rafId = window.requestAnimationFrame(tick);
          };
          rafId = window.requestAnimationFrame(tick);
          const canvasStream = canvas.captureStream(30);
          recordStream = new MediaStream([
            ...canvasStream.getVideoTracks(),
            ...streamRef.current.getAudioTracks(),
          ]);
          mirrorCleanupRef.current = () => {
            active = false;
            window.cancelAnimationFrame(rafId);
            for (const track of canvasStream.getVideoTracks()) {
              track.stop();
            }
          };
        }
      } catch {
        stopMirrorPipeline();
        recordStream = streamRef.current;
      }
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(recordStream, options);
    } catch {
      recorder = new MediaRecorder(recordStream);
    }

    chunksRef.current = [];
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onerror = () => {
      clearTimers();
      stopMirrorPipeline();
      setIsRecording(false);
      setError('Recording hit a snag. Please try again.');
    };

    recorder.onstop = () => {
      clearTimers();
      stopMirrorPipeline();
      setIsRecording(false);
      const durationMs = Math.max(100, Date.now() - startTimeRef.current);
      const finalMime = recorder.mimeType || pickedMime || 'video/mp4';
      const blob = new Blob(chunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);

      stopTracks();
      setCameraReady(false);

      if (!mountedRef.current) {
        URL.revokeObjectURL(url);
        return;
      }

      setRecordedBlob(blob);
      setRecordedUrl(url);
      setRecordedMime(finalMime);
      setRecordedDurationMs(durationMs);
      setElapsedMs(durationMs);
    };

    startTimeRef.current = Date.now();
    setElapsedMs(0);
    setIsRecording(true);
    playCozyShutter();
    // Call start() without timeslice so iOS writes a clean MP4 container on stop()
    recorder.start();

    timerRef.current = window.setInterval(() => {
      setElapsedMs(Math.min(MAX_DURATION_MS, Date.now() - startTimeRef.current));
    }, 50);

    autoStopRef.current = window.setTimeout(() => {
      stopRecording();
    }, MAX_DURATION_MS);
  };

  const handleToggleFlash = async () => {
    setFlashHint(null);
    if (facingMode === 'user') {
      setFlashOn((curr) => !curr);
      return;
    }

    const next = !flashOn;
    if (!next) {
      await applyRearTorch(streamRef.current, false);
      setFlashOn(false);
      return;
    }

    const ok = await applyRearTorch(streamRef.current, true);
    if (ok) {
      setFlashOn(true);
    } else {
      setFlashOn(false);
      setFlashHint(
        'Rear LED flash is not exposed by Safari on this iPhone — screen flash works in selfie mode.',
      );
    }
  };

  const handleRetake = () => {
    clearRecording();
    void openCamera(facingMode);
  };

  const handleFlip = () => {
    if (facingMode === 'environment' && flashOnRef.current) {
      void applyRearTorch(streamRef.current, false);
    }
    setFlashOn(false);
    setFlashHint(null);
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    void openCamera(nextFacing);
  };

  const handleUpload = async () => {
    if (!recordedBlob) return;
    setError(null);
    setUploading(true);
    try {
      const clip = await uploadEncryptedClip({
        coupleId,
        userId,
        aesKey,
        blob: recordedBlob,
        mimeType: recordedMime,
        durationMs: recordedDurationMs,
        localDate,
        hourSlot,
        caption,
      });
      onUploaded(clip);
    } catch (err) {
      setError(formatError(err, 'Could not upload encrypted clip.'));
      setUploading(false);
    }
  };

  const handleClose = () => {
    if (uploading) return;
    clearTimers();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    stopMirrorPipeline();
    stopTracks();
    setFlashOn(false);
    onClose();
  };

  const progressPct = Math.min(100, (elapsedMs / MAX_DURATION_MS) * 100);
  const durationSec = recordedDurationMs / 1000;
  const frontFlashActive = flashOn && facingMode === 'user';
  const zoomPresets = buildZoomPresets(zoomBounds.min, zoomBounds.max);
  const activePresetIdx = getActivePresetIndex(zoom, zoomPresets);
  const previewStyle =
    zoomBounds.mode === 'digital'
      ? {
          transform: facingMode === 'user' ? `scaleX(-1) scale(${zoom})` : `scale(${zoom})`,
          transition: isPinching ? 'none' : 'transform 0.14s ease-out',
        }
      : undefined;

  return (
    <IosSheet
      ariaLabel="Record daily clip"
      dismissible={!uploading}
      onClose={handleClose}
      header={
        <ModalHeader
          title={`${formatHourSlot(hourSlot)} Clip`}
          subtitle="2–4 seconds · Encrypted on phone"
          leftLabel="Cancel"
          leftIcon="close"
          leftDisabled={uploading}
          onLeftClick={handleClose}
        />
      }
    >
      {error && <div className="notice notice-danger">{error}</div>}

      {!recordedUrl ? (
        <>
          <div className={`recorder-frame-wrap ${frontFlashActive ? 'screen-flash-active' : ''}`}>
            <div
              className="video-frame recorder-video-frame"
              data-no-edge-swipe="true"
              onTouchStart={handleViewfinderTouchStart}
              onTouchMove={handleViewfinderTouchMove}
              onTouchEnd={handleViewfinderTouchEnd}
              onTouchCancel={handleViewfinderTouchEnd}
            >
              <video
                ref={previewRef}
                playsInline
                muted
                autoPlay
                className={zoomBounds.mode === 'hardware' && facingMode === 'user' ? 'mirrored' : undefined}
                style={previewStyle}
              />

              {frontFlashActive && (
                <div
                  className={`recorder-screen-flash ${isRecording ? 'recording' : ''}`}
                  aria-hidden="true"
                />
              )}

              {isRecording ? (
                <div className="video-overlay-pill" style={{ zIndex: 6 }}>
                  <span className="rec-dot" />
                  <span>{(elapsedMs / 1000).toFixed(1)}s / 4.0s</span>
                </div>
              ) : flashOn ? (
                <div className="video-overlay-pill recorder-flash-pill" style={{ zIndex: 6 }}>
                  <Zap size={12} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
                  <span>{facingMode === 'user' ? 'Screen Flash' : 'Flash On'}</span>
                </div>
              ) : null}

              <div className="recorder-cam-tools">
                <button
                  type="button"
                  className={`recorder-cam-btn ${flashOn ? 'flash-on' : ''}`}
                  aria-label={flashOn ? 'Turn flash off' : 'Turn flash on'}
                  aria-pressed={flashOn}
                  disabled={!cameraReady || isRecording}
                  onClick={() => void handleToggleFlash()}
                >
                  {flashOn ? (
                    <Zap size={19} fill="currentColor" strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <ZapOff size={18} strokeWidth={2.1} aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  className="recorder-cam-btn"
                  aria-label="Flip camera"
                  disabled={!cameraReady || isRecording}
                  onClick={handleFlip}
                >
                  <RefreshCw size={18} strokeWidth={2.1} aria-hidden="true" />
                </button>
              </div>

              {cameraReady && zoomPresets.length >= 2 && (
                <div className="recorder-zoom-bar" role="group" aria-label="Camera zoom">
                  {zoomPresets.map((preset, idx) => {
                    const active = idx === activePresetIdx;
                    return (
                      <button
                        key={preset}
                        type="button"
                        className={`recorder-zoom-pill ${active ? 'active' : ''}`}
                        aria-label={`Zoom ${formatZoomLabel(preset)}`}
                        aria-pressed={active}
                        onClick={() => applyCameraZoom(preset)}
                      >
                        {active ? formatZoomLabel(zoom, true) : formatZoomLabel(preset, false)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {flashHint && <div className="notice notice-amber">{flashHint}</div>}

          {isRecording && (
            <div className="progress-wrap">
              <div className="progress-track">
                <div className="progress-target-band" aria-hidden="true" />
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <div className="progress-labels">
                <span>0s</span>
                <span>2s sweet spot</span>
                <span>4s auto-stop</span>
              </div>
            </div>
          )}

          <div className="recorder-shutter-bar">
            <span className="recorder-side-meta">
              {flashOn
                ? facingMode === 'user'
                  ? 'Selfie flash'
                  : 'Rear torch'
                : '2–4s clip'}
            </span>

            <button
              type="button"
              className={`recorder-shutter-btn ${isRecording ? 'recording' : ''}`}
              aria-label={isRecording ? 'Stop recording' : 'Start recording'}
              disabled={!cameraReady}
              onClick={isRecording ? stopRecording : startRecording}
            >
              <span className="recorder-shutter-core" aria-hidden="true" />
            </button>

            <span className="recorder-side-meta right">
              {isRecording ? `${(elapsedMs / 1000).toFixed(1)}s` : facingMode === 'user' ? 'Front' : 'Rear'}
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="video-frame">
            <video src={recordedUrl} controls playsInline autoPlay />
            {recordedBlob && (
              <div className="video-overlay-pill">
                {formatBytes(recordedBlob.size)} · {durationSec.toFixed(1)}s
              </div>
            )}
          </div>

          {durationSec < SOFT_MIN_SEC && (
            <div className="notice notice-amber">
              That clip is pretty short ({durationSec.toFixed(1)}s) — totally fine, or retake for 2–4s.
            </div>
          )}

          <label className="field-label">
            Caption (optional, encrypted)
            <input
              type="text"
              className="text-input-plain"
              placeholder="Coffee before my afternoon meeting..."
              maxLength={140}
              value={caption}
              disabled={uploading}
              onChange={(e) => setCaption(e.target.value)}
            />
          </label>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={uploading}
              onClick={() => void handleUpload()}
            >
              <Send size={16} strokeWidth={2.1} aria-hidden="true" />
              <span>{uploading ? 'Encrypting...' : 'Encrypt & Share'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={uploading}
              onClick={handleRetake}
            >
              <RotateCcw size={16} strokeWidth={2.1} aria-hidden="true" />
              <span>Retake</span>
            </button>
          </div>
        </>
      )}
    </IosSheet>
  );
}
