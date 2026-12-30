import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Heart,
  Moon,
  Sun,
} from 'lucide-react';
import { motion } from 'motion/react';
import { formatPresenceStatus, type NudgeKind } from '../lib/presence';
import {
  describeWeatherCode,
  formatPartnerLocalTime,
  formatTemperature,
  getCheckinPreset,
  getPartnerSkyMood,
  type CheckinKind,
  type WeatherIconKey,
} from '../lib/pulse';
import type { Profile } from '../lib/supabase';
import { formatTimezoneDelta } from '../lib/timeline';
import { useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { fetchCurrentWeather, type CachedWeather } from '../lib/weather';
import type { AppTab } from './BottomTabBar';

interface PartnerPulseStripProps {
  myProfile: Profile;
  partner: Profile | null;
  partnerStatus: string | null;
  myStatus: string | null;
  freshPartnerCheckin: { kind: CheckinKind; note?: string; createdAt: string } | null;
  partnerOnline?: boolean;
  partnerTab?: AppTab | null;
  onQuickNudge?: (kind: NudgeKind) => void;
  compact?: boolean;
  onOpen: () => void;
}

function WeatherGlyph({ iconKey }: { iconKey: WeatherIconKey }) {
  const props = { size: 13.5, strokeWidth: 2.1, 'aria-hidden': true as const };
  switch (iconKey) {
    case 'sun':
      return <Sun {...props} />;
    case 'moon':
      return <Moon {...props} />;
    case 'cloud_sun':
      return <CloudSun {...props} />;
    case 'cloud_moon':
      return <CloudMoon {...props} />;
    case 'cloud':
      return <Cloud {...props} />;
    case 'fog':
      return <CloudFog {...props} />;
    case 'drizzle':
      return <CloudDrizzle {...props} />;
    case 'rain':
      return <CloudRain {...props} />;
    case 'snow':
      return <CloudSnow {...props} />;
    case 'storm':
      return <CloudLightning {...props} />;
  }
}

export function PartnerPulseStrip({
  myProfile,
  partner,
  partnerStatus,
  myStatus,
  freshPartnerCheckin,
  partnerOnline = false,
  partnerTab = null,
  onQuickNudge,
  compact = false,
  onOpen,
}: PartnerPulseStripProps) {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<CachedWeather | null>(null);
  const [nudgeBurst, setNudgeBurst] = useState(0);
  const liveMyTz = useLiveDeviceTimezone();

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    const lat = partner?.weather_lat;
    const lon = partner?.weather_lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      setWeather(null);
      return;
    }
    void fetchCurrentWeather(lat, lon).then((res) => {
      if (active) setWeather(res);
    });
    return () => {
      active = false;
    };
  }, [partner?.weather_lat, partner?.weather_lon]);

  if (!partner) return null;

  const partnerClock = formatPartnerLocalTime(
    partner.timezone,
    partner.wake_hour ?? 8,
    partner.sleep_hour ?? 22,
    now,
  );
  const tzDelta = formatTimezoneDelta(liveMyTz, partner.timezone, now);
  const partnerClockLabel = tzDelta.partnerDifferentDay
    ? `${tzDelta.partnerWeekdayShort} ${partnerClock.timeText}`
    : partnerClock.timeText;
  const unit = myProfile.temp_unit === 'C' ? 'C' : 'F';
  const weatherInfo = weather ? describeWeatherCode(weather.weatherCode, weather.isDay) : null;
  const checkinPreset = freshPartnerCheckin ? getCheckinPreset(freshPartnerCheckin.kind) : null;
  const skyMood = getPartnerSkyMood({
    localHour: partnerClock.localHour,
    isQuietHours: partnerClock.isQuietHours,
    weatherCode: weather?.weatherCode,
    isDay: weather?.isDay,
  });
  const cityShort = partner.weather_city ? partner.weather_city.split(',')[0].trim() : null;
  const presenceLabel = formatPresenceStatus(partnerOnline, partnerTab, partner.display_name);

  return (
    <div
      className={`pulse-strip pulse-strip-row ${compact ? 'compact' : 'postcard'} sky-${skyMood} ${
        freshPartnerCheckin ? 'has-checkin' : ''
      } ${partnerOnline ? 'is-partner-online' : ''}`}
    >
      <span className="pulse-sky-fx" aria-hidden="true" />
      <motion.button
        type="button"
        whileTap={{ scale: 0.99 }}
        className="pulse-strip-main-btn"
        onClick={onOpen}
      >
        <div className="pulse-strip-main">
          <div className="pulse-strip-top">
            <span className="pulse-name">{partner.display_name}</span>
            <span className="pulse-dot" aria-hidden="true">·</span>
            <span className="pulse-clock">{partnerClockLabel}</span>

            {partnerOnline && (
              <span className="pulse-meta-pill live">
                <span className="live-breathe-dot" aria-hidden="true" />
                <span>{partnerTab && partnerTab !== 'today' ? presenceLabel?.replace(`${partner.display_name} is in `, 'In ') : 'Here now'}</span>
              </span>
            )}

            {!tzDelta.isSameZone && (
              <span className="pulse-meta-pill">{tzDelta.label}</span>
            )}

            {partnerClock.isQuietHours ? (
              <span className="pulse-meta-pill quiet">
                <Moon size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>Quiet hours</span>
              </span>
            ) : weather && weatherInfo ? (
              <span className="pulse-meta-pill">
                <WeatherGlyph iconKey={weatherInfo.iconKey} />
                <span>{formatTemperature(weather.tempC, unit)}</span>
              </span>
            ) : null}
          </div>

          <div className="pulse-strip-sub">
            {checkinPreset ? (
              <span className="pulse-checkin-line">
                <Heart size={12} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                <span>
                  {checkinPreset.receivedPhrase}
                  {freshPartnerCheckin?.note ? ` · “${freshPartnerCheckin.note}”` : ''}
                </span>
              </span>
            ) : partnerStatus ? (
              <span className="pulse-status-whisper">
                “{partnerStatus}”
                {cityShort && <span className="pulse-city-tag"> · {cityShort}</span>}
              </span>
            ) : (
              <span className="pulse-status-muted">
                {myStatus
                  ? `You: “${myStatus}” · Tap to check in`
                  : cityShort
                    ? `${cityShort} · Tap to send a gentle check-in`
                    : 'Tap to send a gentle check-in or status'}
              </span>
            )}
          </div>
        </div>
      </motion.button>

      {onQuickNudge ? (
        <motion.button
          key={nudgeBurst}
          type="button"
          whileTap={{ scale: 0.84 }}
          animate={nudgeBurst > 0 ? { scale: [1, 1.24, 1] } : undefined}
          transition={{ duration: 0.28 }}
          className={`pulse-quick-nudge-btn ${partnerOnline || freshPartnerCheckin ? 'is-warm' : ''}`}
          aria-label={`Send a quick heart wave to ${partner.display_name}`}
          onClick={() => {
            setNudgeBurst((n) => n + 1);
            onQuickNudge('heart_wave');
          }}
        >
          <Heart
            size={17}
            fill={partnerOnline || freshPartnerCheckin || nudgeBurst > 0 ? 'currentColor' : 'none'}
            strokeWidth={2}
            aria-hidden="true"
          />
        </motion.button>
      ) : (
        <span className="pulse-action-affordance" aria-hidden="true">
          {freshPartnerCheckin ? (
            <Heart size={16} fill="currentColor" strokeWidth={1.8} />
          ) : (
            <ChevronRight size={18} strokeWidth={2} />
          )}
        </span>
      )}
    </div>
  );
}
