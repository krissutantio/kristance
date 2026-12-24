import { useEffect, useRef, useState } from 'react';
import {
  fileExtensionForMime,
  formatBytes,
  pickSupportedAudioMimeType,
  saveBlobToDevice,
} from '../lib/media';

export interface AudioTestResult {
  durationSec: number;
  sizeBytes: number;
  mimeType: string;
}

interface AudioTestCardProps {
  onResult: (result: AudioTestResult) => void;
}

const MAX_AUDIO_MS = 15_000;

export function AudioTestCard({ onResult }: AudioTestCardProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioMime, setAudioMime] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    audioUrlRef.current = audioUrl;
  }, [audioUrl]);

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
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimers();
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        recorderRef.current.stop();
      }
      stopTracks();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
    };
  }, []);

  const clearAudio = () => {
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setAudioDuration(0);
    setAudioMime('');
    setSaveMessage(null);
  };

  const stopRecording = () => {
    clearTimers();
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    setError(null);
    setSaveMessage(null);
    clearAudio();
    stopTracks();

    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      setError('Voice recording is not available in this browser view.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const pickedMime = pickSupportedAudioMimeType();
      const options: MediaRecorderOptions = { audioBitsPerSecond: 48_000 };
      if (pickedMime) {
        options.mimeType = pickedMime;
      }

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = new MediaRecorder(stream);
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
        stopTracks();
        setIsRecording(false);
        setError('Voice recording stopped unexpectedly. Please try again.');
      };

      recorder.onstop = () => {
        clearTimers();
        stopTracks();
        setIsRecording(false);
        const durationSec = Math.max(0.1, (Date.now() - startTimeRef.current) / 1000);
        const finalMime = recorder.mimeType || pickedMime || 'audio/mp4';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const url = URL.createObjectURL(blob);

        setAudioBlob(blob);
        setAudioUrl(url);
        setAudioDuration(durationSec);
        setAudioMime(finalMime);
        setElapsedMs(durationSec * 1000);

        onResult({
          durationSec,
          sizeBytes: blob.size,
          mimeType: finalMime,
        });
      };

      startTimeRef.current = Date.now();
      setElapsedMs(0);
      setIsRecording(true);
      recorder.start();

      timerRef.current = window.setInterval(() => {
        setElapsedMs(Math.min(MAX_AUDIO_MS, Date.now() - startTimeRef.current));
      }, 100);

      autoStopRef.current = window.setTimeout(() => {
        stopRecording();
      }, MAX_AUDIO_MS);
    } catch (err) {
      stopTracks();
      const message = err instanceof Error ? err.message : 'Permission denied';
      setError(`Could not access microphone: ${message}`);
    }
  };

  const handleSave = async () => {
    if (!audioBlob) return;
    const ext = fileExtensionForMime(audioMime, 'm4a');
    const outcome = await saveBlobToDevice(audioBlob, `kristance-voice-note.${ext}`);
    if (outcome === 'shared') {
      setSaveMessage('Opened iPhone Share Sheet to save the voice note.');
    } else if (outcome === 'downloaded') {
      setSaveMessage('Downloaded voice note.');
    } else {
      setSaveMessage(null);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">2. Voice Note Check</h2>
          <p className="card-desc">
            Record a quick voice note (up to 15s) to make sure mic reactions sound clear and stay tiny.
          </p>
        </div>
        {audioBlob && <span className="badge badge-sage">{formatBytes(audioBlob.size)}</span>}
      </div>

      {error && <div className="notice notice-danger">{error}</div>}

      {isRecording ? (
        <button type="button" className="btn btn-danger btn-full" onClick={stopRecording}>
          Stop Voice Note ({(elapsedMs / 1000).toFixed(1)}s / 15s)
        </button>
      ) : (
        <button type="button" className="btn btn-primary btn-full" onClick={() => void startRecording()}>
          {audioUrl ? 'Record Another Voice Note' : 'Record Voice Note'}
        </button>
      )}

      {audioUrl && audioBlob && (
        <>
          <audio src={audioUrl} controls playsInline />

          <div className="stats-grid">
            <div className="stat-item">
              <div className="stat-label">Duration</div>
              <div className="stat-value">{audioDuration.toFixed(1)}s</div>
            </div>
            <div className="stat-item">
              <div className="stat-label">File Size</div>
              <div className="stat-value">{formatBytes(audioBlob.size)}</div>
            </div>
            <div className="stat-item" style={{ gridColumn: '1 / -1' }}>
              <div className="stat-label">Format</div>
              <div className="stat-value">{audioMime || 'default'}</div>
            </div>
          </div>

          {saveMessage && <div className="notice notice-sage">{saveMessage}</div>}

          <button type="button" className="btn btn-secondary btn-full" onClick={() => void handleSave()}>
            Save Audio
          </button>
        </>
      )}
    </section>
  );
}
