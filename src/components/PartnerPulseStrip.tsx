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
import { fetchCurrentWeather, type CachedWeather } from '../lib/weather';

interface PartnerPulseStripProps {
  myProfile: Profile;
  partner: Profile | null;
  partnerStatus: string | null;
  myStatus: string | null;
  freshPartnerCheckin: { kind: CheckinKind; note?: string; createdAt: string } | null;
  compact?: boolean;
  onOpen: () => void;
}

function WeatherGlyph({ iconKey }: { iconKey: WeatherIconKey }) {
  const props = { size: 14, strokeWidth: 2.1, 'aria-hidden': true as const };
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
  compact = false,
  onOpen,
}: PartnerPulseStripProps) {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<CachedWeather | null>(null);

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
  const unit = myProfile.temp_unit === 'C' ? 'C' : 'F';
  const weatherInfo = weather ? describeWeatherCode(weather.weatherCode, weather.isDay) : null;
  const checkinPreset = freshPartnerCheckin ? getCheckinPreset(freshPartnerCheckin.kind) : null;
  const skyMood = getPartnerSkyMood({
    localHour: partnerClock.localHour,
    isQuietHours: partnerClock.isQuietHours,
    weatherCode: weather?.weatherCode,
    isDay: weather?.isDay,
  });

  if (compact) {
    return (
      <motion.button
        type="button"
        whileTap={{ scale: 0.985 }}
        className={`pulse-strip compact sky-${skyMood} ${freshPartnerCheckin ? 'has-checkin' : ''}`}
        onClick={onOpen}
      >
        <span className="pulse-sky-fx" aria-hidden="true" />
        <div className="pulse-strip-main">
          <div className="pulse-strip-top compact">
            <span className="pulse-name">{partner.display_name}</span>
            <span className="pulse-dot" aria-hidden="true">·</span>
            <span className="pulse-clock">{partnerClock.timeText}</span>
          </div>

          <div className="pulse-strip-sub compact">
            {checkinPreset ? (
              <span className="pulse-checkin-line">
                <Heart size={11} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                <span>{checkinPreset.receivedPhrase}</span>
              </span>
            ) : partnerClock.isQuietHours ? (
              <span className="pulse-status-muted inline-icon" style={{ gap: 4 }}>
                <Moon size={11} strokeWidth={2.1} aria-hidden="true" />
                <span>Quiet hours</span>
              </span>
            ) : weather && weatherInfo ? (
              <span className="pulse-status-text inline-icon" style={{ gap: 4 }}>
                <WeatherGlyph iconKey={weatherInfo.iconKey} />
                <span>{formatTemperature(weather.tempC, unit)}</span>
                {partnerStatus && <span>· {partnerStatus}</span>}
              </span>
            ) : (
              <span className={partnerStatus ? 'pulse-status-text' : 'pulse-status-muted'}>
                {partnerStatus ?? (myStatus ? `You: ${myStatus}` : 'Send check-in')}
              </span>
            )}
          </div>
        </div>
      </motion.button>
    );
  }

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.985 }}
      className={`pulse-strip sky-${skyMood} ${freshPartnerCheckin ? 'has-checkin' : ''}`}
      onClick={onOpen}
    >
      <span className="pulse-sky-fx" aria-hidden="true" />
      <div className="pulse-strip-main">
        <div className="pulse-strip-top">
          <span className="pulse-name">{partner.display_name}</span>
          <span className="pulse-dot" aria-hidden="true">·</span>
          <span className="pulse-clock">{partnerClock.timeText}</span>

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
            <span className="pulse-status-text">
              {partnerStatus}
              {partner.weather_city ? ` · ${partner.weather_city.split(',')[0]}` : ''}
            </span>
          ) : (
            <span className="pulse-status-muted">
              {myStatus
                ? `You: ${myStatus} · Tap to check in`
                : 'Tap to send a gentle check-in or status'}
            </span>
          )}
        </div>
      </div>

      <ChevronRight size={18} strokeWidth={2.1} className="pulse-chevron" aria-hidden="true" />
    </motion.button>
  );
}
