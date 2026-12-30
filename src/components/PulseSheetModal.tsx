import { useEffect, useState } from 'react';
import { Award, CloudRain, Heart, Moon, Send, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { playCozyHeartbeat, playCozyTap } from '../lib/cozyAudio';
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
import { formatTimezoneDelta } from '../lib/timeline';
import { useLiveDeviceTimezone } from '../lib/useLiveTodayDate';
import { fetchCurrentWeather, type CachedWeather } from '../lib/weather';
import { IosSheet } from './IosSheet';
import { ModalHeader } from './ModalHeader';
import { Portal } from './Portal';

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
  const [noteDraft, setNoteDraft] = useState('');
  const [busyKind, setBusyKind] = useState<CheckinKind | null>(null);
  const [busyStatus, setBusyStatus] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weather, setWeather] = useState<CachedWeather | null>(null);
  const liveMyTz = useLiveDeviceTimezone();

  useEffect(() => {
    setStatusDraft(myStatus ?? '');
  }, [myStatus]);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(null), 2600);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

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
  const tzDelta = formatTimezoneDelta(liveMyTz, partner.timezone);
  const unit = myProfile.temp_unit === 'C' ? 'C' : 'F';
  const coolingDown = isCheckinPushCoolingDown(partner.last_checkin_push_at);
  const incomingPreset = freshPartnerCheckin ? getCheckinPreset(freshPartnerCheckin.kind) : null;

  const handleSendCheckin = async (kind: CheckinKind) => {
    setError(null);
    setBusyKind(kind);
    const trimmedNote = noteDraft.trim();
    try {
      const row = await sendPartnerCheckin({
        coupleId,
        userId: myProfile.id,
        kind,
        note: trimmedNote || undefined,
        aesKey,
      });
      playCozyHeartbeat();
      setNoteDraft('');
      onCheckinSent(row, kind);
      if (kind === 'hug_back') {
        onAcknowledgeIncoming?.();
      }
      const label = getCheckinPreset(kind).label;
      setToastMsg(
        coolingDown
          ? `Sent “${label}” quietly`
          : partnerClock.isQuietHours
            ? `Sent — ${partner.display_name} will see it when awake`
            : `Sent “${label}” to ${partner.display_name}`,
      );
    } catch (err) {
      setError(formatError(err, 'Could not send check-in.'));
    } finally {
      setBusyKind(null);
    }
  };

  const handleSaveStatus = async (text: string) => {
    setError(null);
    setBusyStatus(true);
    try {
      const updated = await updateMyCozyStatus({
        userId: myProfile.id,
        text,
        aesKey,
      });
      playCozyTap();
      setStatusDraft(text);
      onStatusUpdated(updated);
      setToastMsg(text.trim() ? 'Status updated' : 'Status cleared');
    } catch (err) {
      setError(formatError(err, 'Could not update your status.'));
    } finally {
      setBusyStatus(false);
    }
  };

  const subParts = [
    tzDelta.partnerDifferentDay
      ? `${tzDelta.partnerWeekdayShort} ${partnerClock.timeText}`
      : partnerClock.timeText,
    tzDelta.isSameZone ? 'Same time zone' : tzDelta.label,
  ];
  if (partner.weather_city) subParts.push(partner.weather_city.split(',')[0]);
  if (weather) subParts.push(formatTemperature(weather.tempC, unit));

  const gridPresets = PRIMARY_CHECKIN_PRESETS.slice(0, 4);
  const widePreset = PRIMARY_CHECKIN_PRESETS[4];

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
      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}

      {freshPartnerCheckin && incomingPreset && (
        <section className="card pulse-incoming-card">
          <div>
            <h3 className="card-title">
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
          <h3 className="card-title">Send a gentle check-in</h3>
          <p className="card-desc">
            Warm alerts stay safe — any custom note below is encrypted end to end.
          </p>
        </div>

        <input
          type="text"
          className="text-input-plain"
          placeholder="Add a tiny private note (optional)..."
          maxLength={80}
          value={noteDraft}
          disabled={busyKind !== null}
          onChange={(e) => setNoteDraft(e.target.value)}
        />

        <div className="checkin-grid">
          {gridPresets.map((preset) => {
            const isSent = myFreshCheckinKind === preset.kind;
            return (
              <motion.button
                key={preset.kind}
                type="button"
                whileTap={{ scale: 0.96 }}
                className={`checkin-tile ${isSent ? 'warm' : ''}`}
                disabled={busyKind !== null}
                onClick={() => void handleSendCheckin(preset.kind)}
              >
                <span className="checkin-tile-icon" aria-hidden="true">
                  <CheckinIcon kind={preset.kind} />
                </span>
                <span className="checkin-tile-label">
                  {busyKind === preset.kind ? 'Sending...' : preset.label}
                </span>
                {isSent && <span className="checkin-sent-tag">Sent</span>}
              </motion.button>
            );
          })}
        </div>

        {widePreset && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            className={`checkin-pill ${myFreshCheckinKind === widePreset.kind ? 'warm' : ''}`}
            disabled={busyKind !== null}
            onClick={() => void handleSendCheckin(widePreset.kind)}
          >
            <CheckinIcon kind={widePreset.kind} />
            <span>{busyKind === widePreset.kind ? 'Sending...' : widePreset.label}</span>
            {myFreshCheckinKind === widePreset.kind && (
              <span className="checkin-sent-tag">Sent</span>
            )}
          </motion.button>
        )}
      </section>

      <section className="card">
        <div>
          <h3 className="card-title">Your cozy status</h3>
          <p className="card-desc">
            {partnerStatus
              ? `${partner.display_name}: “${partnerStatus}” · Fades quietly after 12h.`
              : 'Passive “what I’m up to” note — no alert sent, fades after 12h.'}
          </p>
        </div>

        <div className="status-chip-rail" role="group" aria-label="Status presets">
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
            placeholder="Write a short status note..."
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
          Tip: Add your city in <strong>Profile → Weather &amp; City</strong> so your partner sees your local sky (no GPS used).
        </p>
      )}

      <Portal>
        <AnimatePresence>
          {toastMsg && (
            <div className="sheet-toast-wrap" role="status" aria-live="polite">
              <motion.div
                className="sheet-toast-pill"
                initial={{ opacity: 0, y: 12, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                transition={{ duration: 0.18 }}
              >
                {toastMsg}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </Portal>
    </IosSheet>
  );
}
