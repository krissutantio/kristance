import { useEffect, useMemo, useState } from 'react';
import {
  COMMON_TIMEZONES,
  computeTomorrowWakeIso,
  getLocalClockInTimezone,
  getLowKeyHours,
  isCurrentlyPaused,
} from '../lib/promptSchedule';
import {
  enablePromptsOnThisDevice,
  getLocalPushEndpoint,
  sendRealTestPush,
} from '../lib/pushApi';
import { isStandaloneMode } from '../lib/pwa';
import { formatError, supabase, type Profile } from '../lib/supabase';
import { formatHourSlot } from '../lib/timeline';

interface PromptSettingsCardProps {
  profile: Profile;
  onUpdated: () => void;
}

const ALL_HOURS = Array.from({ length: 24 }, (_, i) => i);

export function PromptSettingsCard({ profile, onUpdated }: PromptSettingsCardProps) {
  const isStandalone = useMemo(() => isStandaloneMode(), []);
  const deviceTz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const hasVapidKey = Boolean((import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim());

  const [wakeHour, setWakeHour] = useState<number>(profile.wake_hour ?? 8);
  const [sleepHour, setSleepHour] = useState<number>(profile.sleep_hour ?? 22);
  const [promptMode, setPromptMode] = useState<'hourly' | 'low_key'>(profile.prompt_mode ?? 'hourly');
  const [promptsPaused, setPromptsPaused] = useState<boolean>(profile.prompts_paused ?? false);
  const [promptsPausedUntil, setPromptsPausedUntil] = useState<string | null>(
    profile.prompts_paused_until ?? null,
  );
  const [timezone, setTimezone] = useState<string>(profile.timezone || deviceTz);

  const [localEndpoint, setLocalEndpoint] = useState<string | null>(null);
  const [busyPush, setBusyPush] = useState(false);
  const [busyTest, setBusyTest] = useState(false);
  const [busySave, setBusySave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setWakeHour(profile.wake_hour ?? 8);
    setSleepHour(profile.sleep_hour ?? 22);
    setPromptMode(profile.prompt_mode ?? 'hourly');
    setPromptsPaused(profile.prompts_paused ?? false);
    setPromptsPausedUntil(profile.prompts_paused_until ?? null);
    setTimezone(profile.timezone || deviceTz);
  }, [profile, deviceTz]);

  useEffect(() => {
    let active = true;
    void getLocalPushEndpoint().then((ep) => {
      if (active) setLocalEndpoint(ep);
    });
    return () => {
      active = false;
    };
  }, []);

  const tzOptions = useMemo(() => {
    if (COMMON_TIMEZONES.some((t) => t.value === timezone)) {
      return COMMON_TIMEZONES;
    }
    return [{ value: timezone, label: `${timezone} (current)` }, ...COMMON_TIMEZONES];
  }, [timezone]);

  const localNow = useMemo(() => getLocalClockInTimezone(new Date(), timezone), [timezone]);
  const lowKeyPreview = useMemo(
    () => getLowKeyHours(wakeHour, sleepHour).map(formatHourSlot).join(' · '),
    [wakeHour, sleepHour],
  );
  const pausedNow = isCurrentlyPaused({
    prompts_paused: promptsPaused,
    prompts_paused_until: promptsPausedUntil,
  });

  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  const permissionGranted = notificationSupported && Notification.permission === 'granted';

  const statusBadge = pausedNow ? (
    <span className="badge badge-amber">Paused</span>
  ) : localEndpoint && permissionGranted ? (
    <span className="badge badge-sage">Active</span>
  ) : !isStandalone ? (
    <span className="badge badge-amber">Home Screen needed</span>
  ) : (
    <span className="badge badge-soft">Not enabled</span>
  );

  const handleEnablePush = async () => {
    setError(null);
    setMessage(null);
    setBusyPush(true);
    try {
      const endpoint = await enablePromptsOnThisDevice(profile.id);
      setLocalEndpoint(endpoint);
      setMessage('Prompts enabled on this iPhone! Tap "Send Real Test Push" to verify.');
    } catch (err) {
      setError(formatError(err, 'Could not enable prompts on this iPhone.'));
    } finally {
      setBusyPush(false);
    }
  };

  const handleTestPush = async () => {
    setError(null);
    setMessage(null);
    setBusyTest(true);
    try {
      const stats = await sendRealTestPush(profile.id);
      if (stats.sent > 0) {
        setMessage('Test push sent through Apple! Check your banner or lock screen.');
      } else {
        setError(
          stats.pruned > 0
            ? 'Your old push token expired and was cleaned up — tap "Enable Prompts on This iPhone" again.'
            : 'Push request ran, but no notification was delivered. Check iPhone Settings → Kristance → Notifications.',
        );
        if (stats.pruned > 0) setLocalEndpoint(null);
      }
    } catch (err) {
      setError(formatError(err, 'Could not send test push.'));
    } finally {
      setBusyTest(false);
    }
  };

  const handleSaveSettings = async (override?: {
    prompts_paused?: boolean;
    prompts_paused_until?: string | null;
  }) => {
    if (!supabase) return;
    setError(null);
    setMessage(null);
    setBusySave(true);

    const nextPaused = override?.prompts_paused ?? promptsPaused;
    const nextPausedUntil =
      override && 'prompts_paused_until' in override
        ? override.prompts_paused_until ?? null
        : promptsPausedUntil;

    try {
      const { error: updateErr } = await supabase
        .from('profiles')
        .update({
          wake_hour: wakeHour,
          sleep_hour: sleepHour,
          prompt_mode: promptMode,
          prompts_paused: nextPaused,
          prompts_paused_until: nextPausedUntil,
          timezone,
        })
        .eq('id', profile.id);
      if (updateErr) throw updateErr;

      setPromptsPaused(nextPaused);
      setPromptsPausedUntil(nextPausedUntil);
      setMessage('Prompt schedule saved.');
      onUpdated();
    } catch (err) {
      setError(formatError(err, 'Could not save prompt settings.'));
    } finally {
      setBusySave(false);
    }
  };

  const handlePauseUntilTomorrow = () => {
    const untilIso = computeTomorrowWakeIso(wakeHour, new Date(), timezone);
    void handleSaveSettings({ prompts_paused: false, prompts_paused_until: untilIso });
  };

  const pausedUntilLabel =
    promptsPausedUntil && new Date(promptsPausedUntil).getTime() > Date.now()
      ? new Date(promptsPausedUntil).toLocaleString([], {
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })
      : null;

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Prompts &amp; Waking Hours</h2>
          <p className="card-desc">
            Gentle, generic reminders only during your waking hours in your own time zone.
          </p>
        </div>
        {statusBadge}
      </div>

      {!isStandalone && (
        <div className="notice notice-amber">
          Open Kristance from your <strong>iPhone Home Screen icon</strong> to turn on push notifications.
        </div>
      )}

      {!hasVapidKey && (
        <div className="notice notice-amber">
          Push notifications aren&apos;t connected on this server yet. Add your public push key in your hosting settings to turn them on.
        </div>
      )}

      {error && <div className="notice notice-danger">{error}</div>}
      {message && <div className="notice notice-sage">{message}</div>}

      <div className="btn-row">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busyPush || !hasVapidKey || !isStandalone}
          onClick={() => void handleEnablePush()}
        >
          {busyPush
            ? 'Enabling...'
            : localEndpoint && permissionGranted
              ? 'Refresh Push Token'
              : 'Enable Prompts'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busyTest || !localEndpoint || !permissionGranted}
          onClick={() => void handleTestPush()}
        >
          {busyTest ? 'Sending...' : 'Send Real Test Push'}
        </button>
      </div>

      <div className="divider-line" />

      <div className="segmented" role="tablist" aria-label="Prompt frequency">
        <button
          type="button"
          role="tab"
          aria-selected={promptMode === 'hourly'}
          className={`seg-btn ${promptMode === 'hourly' ? 'active' : ''}`}
          onClick={() => setPromptMode('hourly')}
        >
          Hourly
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={promptMode === 'low_key'}
          className={`seg-btn ${promptMode === 'low_key' ? 'active' : ''}`}
          onClick={() => setPromptMode('low_key')}
        >
          Low-key (4/day)
        </button>
      </div>

      {promptMode === 'low_key' && (
        <p className="helper-text" style={{ textAlign: 'center' }}>
          Low-key schedule: <strong>{lowKeyPreview}</strong>
        </p>
      )}

      <div className="time-grid">
        <label className="field-label">
          Wake up
          <select
            className="select-input"
            value={wakeHour}
            onChange={(e) => setWakeHour(Number(e.target.value))}
          >
            {ALL_HOURS.map((h) => (
              <option key={h} value={h}>
                {formatHourSlot(h)}
              </option>
            ))}
          </select>
        </label>

        <label className="field-label">
          Wind down
          <select
            className="select-input"
            value={sleepHour}
            onChange={(e) => setSleepHour(Number(e.target.value))}
          >
            {ALL_HOURS.map((h) => (
              <option key={h} value={h}>
                {formatHourSlot(h)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="field-label">
        Your time zone ({formatHourSlot(localNow.localHour)} local now)
        <select
          className="select-input"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
        >
          {tzOptions.map((tz) => (
            <option key={tz.value} value={tz.value}>
              {tz.label}
            </option>
          ))}
        </select>
      </label>

      {timezone !== deviceTz && (
        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={() => setTimezone(deviceTz)}
        >
          Sync to This iPhone ({deviceTz})
        </button>
      )}

      <div className="divider-line" />

      <div className="toggle-row">
        <span id="pause-prompts-label">
          <strong>Pause all prompts</strong>
          <small style={{ display: 'block', color: 'var(--text-muted)' }}>
            {pausedUntilLabel ? `Snoozed until ${pausedUntilLabel}` : 'Take a quiet break anytime.'}
          </small>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={promptsPaused}
          aria-labelledby="pause-prompts-label"
          className="ios-switch"
          disabled={busySave}
          onClick={() => {
            const next = !promptsPaused;
            setPromptsPaused(next);
            if (next) setPromptsPausedUntil(null);
            void handleSaveSettings({
              prompts_paused: next,
              prompts_paused_until: next ? null : promptsPausedUntil,
            });
          }}
        >
          <span className="ios-switch-thumb" aria-hidden="true" />
        </button>
      </div>

      <div className="btn-row">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busySave}
          onClick={handlePauseUntilTomorrow}
        >
          Pause Until Tomorrow
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busySave}
          onClick={() =>
            void handleSaveSettings({
              prompts_paused: promptsPaused,
              prompts_paused_until: promptsPaused ? null : promptsPausedUntil,
            })
          }
        >
          {busySave ? 'Saving...' : 'Save Schedule'}
        </button>
      </div>

      {pausedUntilLabel && (
        <button
          type="button"
          className="link-btn"
          style={{ alignSelf: 'center' }}
          onClick={() => void handleSaveSettings({ prompts_paused: false, prompts_paused_until: null })}
        >
          Resume prompts now
        </button>
      )}
    </section>
  );
}
