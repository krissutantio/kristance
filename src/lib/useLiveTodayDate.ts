import { useEffect, useState } from 'react';
import { getCoupleSharedDate, getLocalDateString } from './timeline';

function readDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || 'UTC';
  } catch {
    return 'UTC';
  }
}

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

/**
 * Tracks the device's live IANA timezone so landing in a new country updates
 * every clock, badge, and shared-date calculation without an app restart.
 */
export function useLiveDeviceTimezone(): string {
  const [tz, setTz] = useState(() => readDeviceTimezone());

  useEffect(() => {
    const sync = () => {
      const next = readDeviceTimezone();
      setTz((curr) => (curr === next ? curr : next));
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };

    const intervalId = window.setInterval(sync, 30_000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', sync);
    window.addEventListener('pageshow', sync);
    window.addEventListener('online', sync);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', sync);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('online', sync);
    };
  }, []);

  return tz;
}

/**
 * Returns the symmetric couple-shared calendar date (rolling at 3 AM at the midpoint
 * offset between both partners' time zones) and stays live across rollovers & travel.
 */
export function useLiveCoupleDate(myTz: string, partnerTz?: string | null): string {
  const [coupleDate, setCoupleDate] = useState(() => getCoupleSharedDate(myTz, partnerTz));

  useEffect(() => {
    const sync = () => {
      const next = getCoupleSharedDate(myTz, partnerTz);
      setCoupleDate((curr) => (curr === next ? curr : next));
    };

    sync();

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
  }, [myTz, partnerTz]);

  return coupleDate;
}
