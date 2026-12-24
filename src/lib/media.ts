export type VideoPresetId = 'compact' | 'balanced' | 'crisp';

export interface VideoPreset {
  id: VideoPresetId;
  label: string;
  width: number;
  height: number;
  frameRate: number;
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
}

export const VIDEO_PRESETS: Record<VideoPresetId, VideoPreset> = {
  compact: {
    id: 'compact',
    label: 'Compact (360p)',
    width: 360,
    height: 480,
    frameRate: 24,
    videoBitsPerSecond: 700_000,
    audioBitsPerSecond: 48_000,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced (480p)',
    width: 480,
    height: 640,
    frameRate: 24,
    videoBitsPerSecond: 1_100_000,
    audioBitsPerSecond: 64_000,
  },
  crisp: {
    id: 'crisp',
    label: 'Crisp (720p)',
    width: 720,
    height: 960,
    frameRate: 24,
    videoBitsPerSecond: 1_800_000,
    audioBitsPerSecond: 64_000,
  },
};

const VIDEO_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm',
];

const AUDIO_MIME_CANDIDATES = [
  'audio/mp4',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/aac',
  'audio/webm;codecs=opus',
  'audio/webm',
];

export function pickSupportedVideoMimeType(): string {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return '';
  }
  for (const mime of VIDEO_MIME_CANDIDATES) {
    if (window.MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function pickSupportedAudioMimeType(): string {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return '';
  }
  for (const mime of AUDIO_MIME_CANDIDATES) {
    if (window.MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function fileExtensionForMime(mime: string, fallback: 'mp4' | 'm4a' | 'webm'): string {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('mp4')) return fallback === 'm4a' ? 'm4a' : 'mp4';
  if (lower.includes('aac')) return 'm4a';
  if (lower.includes('webm')) return 'webm';
  return fallback;
}

export async function saveBlobToDevice(blob: Blob, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const fileType = blob.type || (filename.endsWith('.m4a') ? 'audio/mp4' : 'video/mp4');
  const file = new File([blob], filename, { type: fileType });

  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to anchor download if share throws another error
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
