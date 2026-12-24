import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Portal } from './Portal';

interface QrScannerModalProps {
  onScan: (value: string) => void;
  onClose: () => void;
}

export function QrScannerModal({ onScan, onClose }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const cleanup = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const tick = () => {
      if (!active || doneRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (code && code.data) {
              doneRef.current = true;
              cleanup();
              onScan(code.data);
              return;
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera is not available here. Paste the pairing link or code instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (!active) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.muted = true;
          void videoRef.current.play().catch(() => {});
        }
        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Camera permission denied';
        setError(`Could not open camera: ${msg}`);
      }
    };

    void start();

    return () => {
      active = false;
      cleanup();
    };
  }, [onScan]);

  return (
    <Portal>
      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Scan pairing QR code">
      <div className="modal-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Scan Pairing QR</h2>
            <p className="card-desc">
              Point your camera at your partner&apos;s QR code (works in person or over FaceTime).
            </p>
          </div>
        </div>

        {error && <div className="notice notice-danger">{error}</div>}

        <div className="video-frame">
          <video ref={videoRef} playsInline muted autoPlay />
        </div>
        <canvas ref={canvasRef} style={{ display: 'none' }} />

        <button type="button" className="btn btn-secondary btn-full" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
    </Portal>
  );
}
