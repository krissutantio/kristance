import { useEffect, useMemo, useState } from 'react';
import { AudioTestCard, type AudioTestResult } from './AudioTestCard';
import { DiagnosticsCard } from './DiagnosticsCard';
import { PushTestCard, type PushTestResult } from './PushTestCard';
import { VideoTestCard, type VideoTestResult } from './VideoTestCard';
import { getEnvironmentSummary, registerServiceWorker } from '../lib/pwa';

interface HardwareCheckScreenProps {
  onBack?: () => void;
}

export function HardwareCheckScreen({ onBack }: HardwareCheckScreenProps) {
  const env = useMemo(() => getEnvironmentSummary(), []);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [swError, setSwError] = useState<string | null>(null);

  const [videoResult, setVideoResult] = useState<VideoTestResult | null>(null);
  const [audioResult, setAudioResult] = useState<AudioTestResult | null>(null);
  const [pushResult, setPushResult] = useState<PushTestResult | null>(null);

  useEffect(() => {
    let active = true;
    registerServiceWorker()
      .then((reg) => {
        if (active) setSwRegistration(reg);
      })
      .catch((err: unknown) => {
        if (active) {
          setSwError(err instanceof Error ? err.message : 'Service worker registration failed.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="ios-app">
      <header className="ios-topbar">
        <div>
          <h1 className="ios-topbar-title">iPhone Check</h1>
          <p className="ios-topbar-sub">Step 0 hardware &amp; push test</p>
        </div>
        {onBack && (
          <button type="button" className="icon-btn" onClick={onBack}>
            Back
          </button>
        )}
      </header>
      <main className="ios-content">

      {!env.isStandalone && (
        <div className="banner">
          <strong>Add to your iPhone Home Screen first</strong>
          In Safari, tap the <strong>Share</strong> button, choose <strong>Add to Home Screen</strong>, then open Kristance from that icon to test notifications and full-screen recording.
        </div>
      )}

      {swError && <div className="notice notice-danger">{swError}</div>}

      <VideoTestCard onResult={setVideoResult} />
      <AudioTestCard onResult={setAudioResult} />
      <PushTestCard
        swRegistration={swRegistration}
        isStandalone={env.isStandalone}
        onResult={setPushResult}
      />
      <DiagnosticsCard
        env={env}
        videoResult={videoResult}
        audioResult={audioResult}
        pushResult={pushResult}
      />

      <footer className="app-footer">
        Everything in this hardware check stays on your iPhone — nothing is uploaded.
      </footer>
      </main>
    </div>
  );
}
