import { useEffect, useMemo, useState } from 'react';
import { AudioTestCard, type AudioTestResult } from './components/AudioTestCard';
import { DiagnosticsCard } from './components/DiagnosticsCard';
import { PushTestCard, type PushTestResult } from './components/PushTestCard';
import { VideoTestCard, type VideoTestResult } from './components/VideoTestCard';
import { getEnvironmentSummary, registerServiceWorker } from './lib/pwa';

export function App() {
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
    <main className="app-shell">
      <header className="app-header">
        <h1 className="app-title">Kristance</h1>
        <p className="app-subtitle">Step 0 · iPhone Check</p>
      </header>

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
        Everything here stays on your iPhone — nothing is uploaded yet.
      </footer>
    </main>
  );
}

export default App;
