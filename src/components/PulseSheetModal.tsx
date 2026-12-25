import { useEffect, useState } from 'react';
import {
  Award,
  CloudRain,
  Heart,
  Moon,
  Sparkles,
  Send,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  PRIMARY_CHECKIN_PRESETS,
  STATUS_PRESETS,
  formatPartnerLocalTime,
  formatTemperature,
  getCheckinPreset,
  isCheckinPushCoolingDown,
  type CheckinKind,
} from '../lib/pulse';
import { sendPartnerCheckin, updateMyCozyStatus } from '../lib/pulseApi';
import { formatError, type PartnerCheckinRow, type Profile } from '../lib/supabase';
import { fetchCurrentWeather, type CachedWeather } from '../lib/weather';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';

interface PulseSheetModalProps {
  myProfile: Profile;
  partner: Profile;
  coupleId: string;
  aesKey: CryptoKey;
  myStatus: string | null;
  partnerStatus: string | null;
  freshPartnerCheckin: { kind: CheckinKind; note?: string; createdAt: string } | null;
  myFreshCheckinKind: CheckinKind | null;
  onAcknowledgeIncoming?: () => void;
  onStatusUpdated: (nextProfile: Profile) => void;
  onCheckinSent: (row: PartnerCheckinRow, kind: CheckinKind) => void;
  onClose: () => void;
}

function CheckinIcon({ kind }: { kind: CheckinKind }) {
  const props = { size: 17, strokeWidth: 2.1, 'aria-hidden': true as const };
  switch (kind) {
    case 'thinking':
      return <Sparkles {...props} />;
    case 'miss_you':
      return <Heart {...props} />;
    case 'rough_day':
      return <CloudRain {...props} />;
    case 'proud':
      return <Award {...props} />;
    case 'sweet_dreams':
      return <Moon {...props} />;
    default:
      return <Heart {...props} />;
  }
}

export function PulseSheetModal({
  myProfile,
  partner,
  coupleId,
  aesKey,
  myStatus,
  partnerStatus,
  freshPartnerCheckin,
  myFreshCheckinKind,
  onAcknowledgeIncoming,
  onStatusUpdated,
  onCheckinSent,
  onClose,
}: PulseSheetModalProps) {
  const [statusDraft, setStatusDraft] = useState(myStatus ?? '');
  const [busyKind, setBusyKind] = useState<CheckinKind | null>(null);
  const [busyStatus, setBusyStatus] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weather, setWeather] = useState<CachedWeather | null>(null);

  useEffect(() => {
    setStatusDraft(myStatus ?? '');
  }, [myStatus]);

  useEffect(() => {
    let active = true;
    if (typeof partner.weather_lat === 'number' && typeof partner.weather_lon === 'number') {
      void fetchCurrentWeather(partner.weather_lat, partner.weather_lon).then((res) => {
        if (active) setWeather(res);
      });
    }
    return () => {
      active = false;
    };
  }, [partner.weather_lat, partner.weather_lon]);

  const partnerClock = formatPartnerLocalTime(
    partner.timezone,
    partner.wake_hour ?? 8,
    partner.sleep_hour ?? 22,
  );
  const unit = myProfile.temp_unit === 'C' ? 'C' : 'F';
  const coolingDown = isCheckinPushCoolingDown(partner.last_checkin_push_at);
  const incomingPreset = freshPartnerCheckin ? getCheckinPreset(freshPartnerCheckin.kind) : null;

  const handleSendCheckin = async (kind: CheckinKind) => {
    setError(null);
    setFeedback(null);
    setBusyKind(kind);
    try {
      const row = await sendPartnerCheckin({
        coupleId,
        userId: myProfile.id,
        kind,
        aesKey,
      });
      onCheckinSent(row, kind);
      if (kind === 'hug_back') {
        onAcknowledgeIncoming?.();
      }
      const label = getCheckinPreset(kind).label;
      setFeedback(
        coolingDown
          ? `Sent “${label}” (no extra alert right now — keeping ${partner.display_name}'s screen calm).`
          : partnerClock.isQuietHours
            ? `Sent “${label}” (quiet hours — she'll see it when awake).`
            : `Sent “${label}” to ${partner.display_name}!`,
      );
    } catch (err) {
      setError(formatError(err, 'Could not send check-in.'));
    } finally {
      setBusyKind(null);
    }
  };

  const handleSaveStatus = async (text: string) => {
    setError(null);
    setFeedback(null);
    setBusyStatus(true);
    try {
      const updated = await updateMyCozyStatus({
        userId: myProfile.id,
        text,
        aesKey,
      });
      setStatusDraft(text);
      onStatusUpdated(updated);
      setFeedback(text.trim() ? `Updated status to “${text.trim()}”.` : 'Cleared your status.');
    } catch (err) {
      setError(formatError(err, 'Could not update your status.'));
    } finally {
      setBusyStatus(false);
    }
  };

  const subParts = [partnerClock.timeText];
  if (partner.weather_city) subParts.push(partner.weather_city.split(',')[0]);
  if (weather) subParts.push(formatTemperature(weather.tempC, unit));
  if (partnerStatus) subParts.push(partnerStatus);

  return (
    <IosSheet
      ariaLabel="Partner pulse and check-ins"
      onClose={onClose}
      header={
        <ModalHeader
          title={partner.display_name}
          subtitle={subParts.join(' · ')}
          leftLabel="Done"
          leftIcon="close"
          onLeftClick={onClose}
        />
      }
    >
      {error && <div className="notice notice-danger">{error}</div>}
      {feedback && <div className="notice notice-sage">{feedback}</div>}

      {freshPartnerCheckin && incomingPreset && (
        <section className="card pulse-incoming-card">
          <div>
            <h3 className="card-title" style={{ fontSize: 16 }}>
              {partner.display_name} {incomingPreset.receivedPhrase}
            </h3>
            <p className="card-desc">
              {new Date(freshPartnerCheckin.createdAt).toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              })}
              {freshPartnerCheckin.note ? ` · “${freshPartnerCheckin.note}”` : ''}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-full"
            disabled={busyKind !== null}
            onClick={() => void handleSendCheckin('hug_back')}
          >
            <Heart size={16} fill="currentColor" aria-hidden="true" />
            <span>{busyKind === 'hug_back' ? 'Sending...' : incomingPreset.replyLabel}</span>
          </button>
        </section>
      )}

      <section className="card">
        <div>
          <h3 className="card-title" style={{ fontSize: 16 }}>Send a Gentle Check-In</h3>
          <p className="card-desc">
            One-tap ping that alerts {partner.display_name} quietly (no exact wording on lock screen).
          </p>
        </div>

        <div className="checkin-list">
          {PRIMARY_CHECKIN_PRESETS.map((preset) => {
            const isSent = myFreshCheckinKind === preset.kind;
            return (
              <motion.button
                key={preset.kind}
                type="button"
                whileTap={{ scale: 0.97 }}
                className={`checkin-pill ${isSent ? 'warm' : ''}`}
                disabled={busyKind !== null}
                onClick={() => void handleSendCheckin(preset.kind)}
              >
                <CheckinIcon kind={preset.kind} />
                <span>{busyKind === preset.kind ? 'Sending...' : preset.label}</span>
                {isSent && <span className="checkin-sent-tag">Sent</span>}
              </motion.button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <div>
          <h3 className="card-title" style={{ fontSize: 16 }}>Your Cozy Status</h3>
          <p className="card-desc">
            {partnerStatus
              ? `${partner.display_name}: “${partnerStatus}” · Passive vibe (no alert), fades after 12h.`
              : 'Passive “what I’m up to” vibe — no alert sent, fades after 12h.'}
          </p>
        </div>

        <div className="pill-group">
          {STATUS_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`quick-note-chip ${statusDraft === preset ? 'active-status' : ''}`}
              disabled={busyStatus}
              onClick={() => void handleSaveStatus(preset)}
            >
              {preset}
            </button>
          ))}
        </div>

        <form
          className="todo-add-row"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveStatus(statusDraft);
          }}
        >
          <input
            type="text"
            className="text-input-plain"
            placeholder="Custom note (encrypted)..."
            maxLength={48}
            value={statusDraft}
            disabled={busyStatus}
            onChange={(e) => setStatusDraft(e.target.value)}
          />
          <button
            type="submit"
            className="record-pill-btn inline-icon"
            disabled={busyStatus || !statusDraft.trim()}
          >
            <Send size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>Set</span>
          </button>
        </form>

        {myStatus && (
          <button
            type="button"
            className="link-btn"
            style={{ alignSelf: 'center' }}
            disabled={busyStatus}
            onClick={() => void handleSaveStatus('')}
          >
            Clear my status
          </button>
        )}
      </section>

      {!partner.weather_city && (
        <p className="helper-text" style={{ textAlign: 'center' }}>
          Tip: Add your city in <strong>You → Weather &amp; City</strong> so your partner can see your local weather (no GPS used).
        </p>
      )}
    </IosSheet>
  );
}
