export interface EnvironmentSummary {
  userAgent: string;
  isIOS: boolean;
  isStandalone: boolean;
  hasMediaRecorder: boolean;
  hasNotificationAPI: boolean;
  hasPushManager: boolean;
  hasWebShareFiles: boolean;
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaMatch || iosStandalone;
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua);
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return navigator.serviceWorker.ready;
}

export function getEnvironmentSummary(): EnvironmentSummary {
  const hasMediaRecorder = typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined';
  const hasNotificationAPI = typeof window !== 'undefined' && 'Notification' in window;
  const hasPushManager = typeof window !== 'undefined' && 'PushManager' in window;

  let hasWebShareFiles = false;
  if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
    try {
      const dummy = new File(['ok'], 'test.mp4', { type: 'video/mp4' });
      hasWebShareFiles = navigator.canShare({ files: [dummy] });
    } catch {
      hasWebShareFiles = false;
    }
  }

  return {
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    isIOS: isIOS(),
    isStandalone: isStandaloneMode(),
    hasMediaRecorder,
    hasNotificationAPI,
    hasPushManager,
    hasWebShareFiles,
  };
}
