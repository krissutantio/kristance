import { useEffect, useState } from 'react';
import { getLocalDateString } from './timeline';

/**
 * Returns the device's current local YYYY-MM-DD date string and keeps it live
 * across midnight rollovers when an iPhone Home Screen PWA wakes from suspension.
 */
export function useLiveTodayDate(): string {
  const [todayDate, setTodayDate] = useState(() => getLocalDateString());

  useEffect(() => {
    const sync = () => {
      const next = getLocalDateString();
      setTodayDate((curr) => (curr === next ? curr : next));
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };

    const intervalId = window.setInterval(sync, 30_000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', sync);
    window.addEventListener('pageshow', sync);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, []);

  return todayDate;
}
