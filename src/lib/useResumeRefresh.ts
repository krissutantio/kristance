import { useEffect, useRef } from 'react';

/**
 * Re-runs a refresh callback when the app returns to foreground (visibilitychange)
 * or regains network connectivity (online), debounced by minIntervalMs.
 */
export function useResumeRefresh(onResume: () => void, minIntervalMs = 3000): void {
  const callbackRef = useRef(onResume);
  const lastRunRef = useRef(0);

  callbackRef.current = onResume;

  useEffect(() => {
    const trigger = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (now - lastRunRef.current < minIntervalMs) return;
      lastRunRef.current = now;
      callbackRef.current();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        trigger();
      }
    };

    const onOnline = () => {
      trigger();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [minIntervalMs]);
}
