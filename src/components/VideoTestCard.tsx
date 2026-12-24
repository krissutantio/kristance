import { useEffect, useRef, useState } from 'react';
import {
  VIDEO_PRESETS,
  type VideoPresetId,
  fileExtensionForMime,
  formatBytes,
  pickSupportedVideoMimeType,
  saveBlobToDevice,
} from '../lib/media';

export interface VideoTestResult {
  presetLabel: string;
  durationSec: number;
  sizeBytes: number;
  mimeType: string;
  width: number;
  height: number;
  facingMode: 'user' | 'environment';
}

interface VideoTestCardProps {
  onResult: (result: VideoTestResult) => void;
}

const MAX_DURATION_MS = 4000;
const MIN_DURATION_SEC = 2.0;

export function VideoTestCard({ onResult }: VideoTestCardProps) {
  const [presetId, setPresetId] = useState<VideoPresetId>('balanced');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedDuration, setRecordedDuration] = useState(0);
  const [recordedMime, setRecordedMime] = useState('');
  const [recordedDims, setRecordedDims] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const previewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const recordedUrlRef = useRef<string | null>(null);

  useEffect(() => {
    recordedUrlRef.current = recordedUrl;
  }, [recordedUrl]);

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

  const stopTracks = () => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (previewRef.current) {
      previewRef.current.srcObject = null;
    }
  };

  const attachPreviewStream = (stream: MediaStream) => {
    const videoEl = previewRef.current;
    if (!videoEl) return;
    videoEl.srcObject = stream;
    videoEl.muted = true; // Imperatively set for iOS Safari autoplay reliability
    void videoEl.play().catch(() => {
      // Ignore autoplay errors triggered during teardown
    });
  };

  useEffect(() => {
    if (cameraOpen && streamRef.current && previewRef.current) {
      attachPreviewStream(streamRef.current);
    }
  }, [cameraOpen, facingMode]);

  useEffect(() => {
    return () => {
      clearTimers();
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopTracks();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
    };
  }, []);

  const clearRecording = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordedDuration(0);
    setRecordedMime('');
    setRecordedDims({ width: 0, height: 0 });
    setSaveMessage(null);
  };

  const openCamera = async (nextPresetId: VideoPresetId, nextFacing: 'user' | 'environment') => {
    setError(null);
    setSaveMessage(null);
    clearTimers();

    // Always release existing tracks before opening a new stream on iOS
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    stopTracks();

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not available in this browser view.');
      setCameraOpen(false);
      return;
    }

    const preset = VIDEO_PRESETS[nextPresetId];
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
      streamRef.current = stream;
      setCameraOpen(true);
      setFacingMode(nextFacing);
      // Attach on next frame if video node is already mounted
      requestAnimationFrame(() => attachPreviewStream(stream));
    } catch (err) {
      setCameraOpen(false);
      const message = err instanceof Error ? err.message : 'Permission denied';
      setError(`Could not open camera/mic: ${message}. Check Safari/Kristance permissions in iPhone Settings.`);
    }
  };

  const closeCamera = () => {
    clearTimers();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    stopTracks();
    setIsRecording(false);
    setCameraOpen(false);
    setElapsedMs(0);
  };

  const handlePresetChange = (nextId: VideoPresetId) => {
    setPresetId(nextId);
    if (cameraOpen && !isRecording) {
      void openCamera(nextId, facingMode);
    }
  };

  const handleSwitchCamera = () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    void openCamera(presetId, nextFacing);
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
    setSaveMessage(null);
    if (!streamRef.current) {
      setError('Open the camera first before recording.');
      return;
    }
    if (typeof window.MediaRecorder === 'undefined') {
      setError('MediaRecorder is not supported in this browser.');
      return;
    }

    clearRecording();

    const preset = VIDEO_PRESETS[presetId];
    const pickedMime = pickSupportedVideoMimeType();
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: preset.videoBitsPerSecond,
      audioBitsPerSecond: preset.audioBitsPerSecond,
    };
    if (pickedMime) {
      options.mimeType = pickedMime;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(streamRef.current, options);
    } catch {
      recorder = new MediaRecorder(streamRef.current);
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
      setIsRecording(false);
      setError('Recording hit a snag. Try closing and reopening the camera.');
    };

    recorder.onstop = () => {
      clearTimers();
      setIsRecording(false);
      const durationSec = Math.max(0.1, (Date.now() - startTimeRef.current) / 1000);
      const finalMime = recorder.mimeType || pickedMime || 'video/mp4';
      const blob = new Blob(chunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);

      setRecordedBlob(blob);
      setRecordedUrl(url);
      setRecordedDuration(durationSec);
      setRecordedMime(finalMime);
      setElapsedMs(durationSec * 1000);

      // Pause live camera after capture so iOS frees mic/camera while reviewing
      stopTracks();
      setCameraOpen(false);

      onResult({
        presetLabel: preset.label,
        durationSec,
        sizeBytes: blob.size,
        mimeType: finalMime,
        width: 0,
        height: 0,
        facingMode,
      });
    };

    startTimeRef.current = Date.now();
    setElapsedMs(0);
    setIsRecording(true);

    // Call start() without timeslice so iOS writes a clean MP4 container on stop()
    recorder.start();

    timerRef.current = window.setInterval(() => {
      const next = Math.min(MAX_DURATION_MS, Date.now() - startTimeRef.current);
      setElapsedMs(next);
    }, 50);

    autoStopRef.current = window.setTimeout(() => {
      stopRecording();
    }, MAX_DURATION_MS);
  };

  const handleRecordedMetadata = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = event.currentTarget;
    const width = el.videoWidth || 0;
    const height = el.videoHeight || 0;
    setRecordedDims({ width, height });
    if (recordedBlob) {
      onResult({
        presetLabel: VIDEO_PRESETS[presetId].label,
        durationSec: recordedDuration,
        sizeBytes: recordedBlob.size,
        mimeType: recordedMime,
        width,
        height,
        facingMode,
      });
    }
  };

  const handleSave = async () => {
    if (!recordedBlob) return;
    const ext = fileExtensionForMime(recordedMime, 'mp4');
    const filename = `kristance-test-clip.${ext}`;
    const outcome = await saveBlobToDevice(recordedBlob, filename);
    if (outcome === 'shared') {
      setSaveMessage('Opened iPhone Share Sheet. Tap "Save Video" to keep it in Photos.');
    } else if (outcome === 'downloaded') {
      setSaveMessage('Downloaded clip to Files.');
    } else {
      setSaveMessage(null);
    }
  };

  const handleRecordAgain = () => {
    clearRecording();
    void openCamera(presetId, facingMode);
  };

  const sizeUnderLimit = recordedBlob !== null && recordedBlob.size <= 1_048_576;
  const progressPct = Math.min(100, (elapsedMs / MAX_DURATION_MS) * 100);

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">1. Video Clip Check</h2>
          <p className="card-desc">
            Record a 2–4 second clip to test your iPhone camera, mic, and real file size (target: under 1 MB).
          </p>
        </div>
        {recordedBlob && (
          <span className={`badge ${sizeUnderLimit ? 'badge-sage' : 'badge-amber'}`}>
            {formatBytes(recordedBlob.size)}
          </span>
        )}
      </div>

      <div className="pill-group" role="group" aria-label="Video quality preset">
        {(Object.keys(VIDEO_PRESETS) as VideoPresetId[]).map((id) => {
          const preset = VIDEO_PRESETS[id];
          return (
            <button
              key={id}
              type="button"
              className={`pill ${presetId === id ? 'active' : ''}`}
              disabled={isRecording}
              onClick={() => handlePresetChange(id)}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {error && <div className="notice notice-danger">{error}</div>}

      {cameraOpen && (
        <>
          <div className="video-frame">
            <video
              ref={previewRef}
              playsInline
              muted
              autoPlay
              className={facingMode === 'user' ? 'mirrored' : undefined}
            />
            {isRecording && (
              <div className="video-overlay-pill">
                <span className="rec-dot" />
                <span>{(elapsedMs / 1000).toFixed(1)}s / 4.0s</span>
              </div>
            )}
          </div>

          {isRecording && (
            <div className="progress-wrap">
              <div className="progress-track">
                <div className="progress-target-band" aria-hidden="true" />
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <div className="progress-labels">
                <span>0s</span>
                <span>2s min</span>
                <span>4s auto-stop</span>
              </div>
            </div>
          )}

          <div className="btn-row">
            {!isRecording ? (
              <>
                <button type="button" className="btn btn-primary" onClick={startRecording}>
                  Record 2–4s Clip
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleSwitchCamera}>
                  Flip Camera
                </button>
                <button type="button" className="btn btn-secondary" onClick={closeCamera}>
                  Close
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-danger btn-full" onClick={stopRecording}>
                Stop Recording ({(elapsedMs / 1000).toFixed(1)}s)
              </button>
            )}
          </div>
        </>
      )}

      {!cameraOpen && !recordedUrl && (
        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={() => void openCamera(presetId, facingMode)}
        >
          Open Camera
        </button>
      )}

      {recordedUrl && recordedBlob && (
        <>
          <div className="video-frame">
            <video
              src={recordedUrl}
              controls
              playsInline
              onLoadedMetadata={handleRecordedMetadata}
            />
          </div>

          {recordedDuration < MIN_DURATION_SEC && (
            <div className="notice notice-amber">
              This clip is {recordedDuration.toFixed(1)}s — try holding for at least 2.0s to measure a full clip size.
            </div>
          )}

          <div className="stats-grid">
            <div className="stat-item">
              <div className="stat-label">Duration</div>
              <div className="stat-value">{recordedDuration.toFixed(2)}s</div>
            </div>
            <div className="stat-item">
              <div className="stat-label">File Size</div>
              <div className="stat-value">
                {formatBytes(recordedBlob.size)} {sizeUnderLimit ? '(fits!)' : '(over 1 MB)'}
              </div>
            </div>
            <div className="stat-item">
              <div className="stat-label">Resolution</div>
              <div className="stat-value">
                {recordedDims.width > 0 ? `${recordedDims.width} × ${recordedDims.height}` : 'Checking...'}
              </div>
            </div>
            <div className="stat-item">
              <div className="stat-label">Format</div>
              <div className="stat-value">{recordedMime || 'default'}</div>
            </div>
          </div>

          {saveMessage && <div className="notice notice-sage">{saveMessage}</div>}

          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={() => void handleSave()}>
              Save to iPhone
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleRecordAgain}>
              Record Again
            </button>
          </div>
        </>
      )}
    </section>
  );
}
