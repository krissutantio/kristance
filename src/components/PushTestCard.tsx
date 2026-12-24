import { useState } from 'react';
import {
  requestNotificationPermission,
  sendLocalNotification,
  subscribeToRemotePush,
} from '../lib/push';

export interface PushTestResult {
  permission: NotificationPermission | 'unsupported';
  localTested: boolean;
  remoteSubscribed: boolean;
  endpointHost?: string;
}

interface PushTestCardProps {
  swRegistration: ServiceWorkerRegistration | null;
  isStandalone: boolean;
  onResult: (result: PushTestResult) => void;
}

function getInitialPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function PushTestCard({ swRegistration, isStandalone, onResult }: PushTestCardProps) {
  const envPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    getInitialPermission,
  );
  const [localTested, setLocalTested] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [vapidKeyInput, setVapidKeyInput] = useState(envPublicKey);
  const [subscriptionJson, setSubscriptionJson] = useState<string | null>(null);
  const [endpointPreview, setEndpointPreview] = useState<string | null>(null);
  const [copiedSub, setCopiedSub] = useState(false);

  const emit = (next: Partial<PushTestResult>) => {
    onResult({
      permission: next.permission ?? permission,
      localTested: next.localTested ?? localTested,
      remoteSubscribed: next.remoteSubscribed ?? Boolean(subscriptionJson),
      endpointHost: next.endpointHost,
    });
  };

  const handleEnable = async () => {
    setError(null);
    setStatusMessage(null);
    try {
      const next = await requestNotificationPermission();
      setPermission(next);
      emit({ permission: next });
      if (next === 'granted') {
        setStatusMessage('Notifications enabled! Try sending a test alert below.');
      } else if (next === 'denied') {
        setError('Notifications are blocked. Enable them in iPhone Settings → Kristance → Notifications.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request notification permission.');
    }
  };

  const handleLocalTest = async (delayMs: number) => {
    setError(null);
    setStatusMessage(null);
    if (!swRegistration) {
      setError('Service worker is not ready yet. Wait a second or reopen the app.');
      return;
    }
    if (permission !== 'granted') {
      setError('Tap "Enable Notifications" first.');
      return;
    }
    try {
      await sendLocalNotification(swRegistration, {
        delayMs,
        title: 'Kristance',
        body: delayMs > 0 ? 'Lock-screen notification check worked!' : 'Notifications are working!',
      });
      setLocalTested(true);
      emit({ localTested: true });
      if (delayMs > 0) {
        setStatusMessage('Scheduled! Lock your iPhone right now — alert arrives in ~5 seconds.');
      } else {
        setStatusMessage('Test alert sent! Check the top of your screen.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send local notification.');
    }
  };

  const handleSubscribeRemote = async () => {
    setError(null);
    setStatusMessage(null);
    setCopiedSub(false);
    if (!swRegistration) {
      setError('Service worker is not ready yet.');
      return;
    }
    if (permission !== 'granted') {
      setError('Enable notifications first before subscribing to Apple Push.');
      return;
    }
    try {
      const sub = await subscribeToRemotePush(swRegistration, vapidKeyInput);
      const serialized = JSON.stringify(sub);
      setSubscriptionJson(serialized);

      let preview = 'Subscribed';
      let host: string | undefined;
      if (sub.endpoint) {
        const parsed = new URL(sub.endpoint);
        host = parsed.host;
        const tail = parsed.pathname.length > 14 ? `…${parsed.pathname.slice(-10)}` : parsed.pathname;
        preview = `${parsed.host}${tail}`;
      }
      setEndpointPreview(preview);
      emit({ remoteSubscribed: true, endpointHost: host });
      setStatusMessage('Subscribed to Apple Push! Copy the JSON below to run the Mac push test.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not subscribe to Apple Push.');
    }
  };

  const handleCopySubscription = async () => {
    if (!subscriptionJson) return;
    try {
      await navigator.clipboard.writeText(subscriptionJson);
      setCopiedSub(true);
      setTimeout(() => setCopiedSub(false), 2000);
    } catch {
      setError('Could not auto-copy. Select and copy the JSON text manually.');
    }
  };

  const permissionBadge =
    permission === 'granted' ? (
      <span className="badge badge-sage">Allowed</span>
    ) : permission === 'denied' ? (
      <span className="badge badge-danger">Blocked</span>
    ) : permission === 'unsupported' ? (
      <span className="badge badge-amber">Home Screen needed</span>
    ) : (
      <span className="badge badge-soft">Not asked yet</span>
    );

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">3. Notification Check</h2>
          <p className="card-desc">
            Verify iPhone Home Screen alerts so hourly prompts arrive reliably.
          </p>
        </div>
        {permissionBadge}
      </div>

      {!isStandalone && (
        <div className="notice notice-amber">
          On iPhone, notifications only work after you tap <strong>Share → Add to Home Screen</strong> in Safari and open Kristance from the new icon.
        </div>
      )}

      {error && <div className="notice notice-danger">{error}</div>}
      {statusMessage && <div className="notice notice-sage">{statusMessage}</div>}

      <button
        type="button"
        className="btn btn-primary btn-full"
        disabled={permission === 'unsupported' || permission === 'granted'}
        onClick={() => void handleEnable()}
      >
        {permission === 'granted' ? 'Notifications Enabled' : 'Enable Notifications'}
      </button>

      <div className="btn-row">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={permission !== 'granted' || !swRegistration}
          onClick={() => void handleLocalTest(0)}
        >
          Send Test Now
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={permission !== 'granted' || !swRegistration}
          onClick={() => void handleLocalTest(5000)}
        >
          Send in 5s (Lock-Screen Test)
        </button>
      </div>

      <details className="sub-panel">
        <summary>Remote Apple Push Test (Optional)</summary>
        <div className="sub-panel-body">
          <p className="card-desc" style={{ marginTop: 0 }}>
            Tests a real server-to-iPhone push through Apple&apos;s push service using a temporary public key from your Mac.
          </p>

          <label className="field-label">
            Public VAPID Key
            <input
              type="text"
              className="text-input"
              placeholder="Paste public key from npm run push:vapid"
              value={vapidKeyInput}
              onChange={(e) => setVapidKeyInput(e.target.value)}
            />
          </label>

          <button
            type="button"
            className="btn btn-secondary btn-full"
            disabled={permission !== 'granted' || !swRegistration}
            onClick={() => void handleSubscribeRemote()}
          >
            Subscribe to Apple Push
          </button>

          {endpointPreview && (
            <div className="stat-item">
              <div className="stat-label">Apple Push Endpoint</div>
              <div className="stat-value">{endpointPreview}</div>
            </div>
          )}

          {subscriptionJson && (
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => void handleCopySubscription()}
            >
              {copiedSub ? 'Copied Subscription JSON!' : 'Copy Subscription JSON'}
            </button>
          )}
        </div>
      </details>
    </section>
  );
}
