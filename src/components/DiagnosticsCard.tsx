import { useState } from 'react';
import { formatBytes } from '../lib/media';
import type { EnvironmentSummary } from '../lib/pwa';
import type { AudioTestResult } from './AudioTestCard';
import type { PushTestResult } from './PushTestCard';
import type { VideoTestResult } from './VideoTestCard';

interface DiagnosticsCardProps {
  env: EnvironmentSummary;
  videoResult: VideoTestResult | null;
  audioResult: AudioTestResult | null;
  pushResult: PushTestResult | null;
}

export function DiagnosticsCard({
  env,
  videoResult,
  audioResult,
  pushResult,
}: DiagnosticsCardProps) {
  const [copied, setCopied] = useState(false);

  const videoSummary = videoResult
    ? `${videoResult.presetLabel}, ${videoResult.durationSec.toFixed(1)}s, ${formatBytes(videoResult.sizeBytes)}, ${videoResult.width || '?'}x${videoResult.height || '?'}, ${videoResult.mimeType}`
    : 'Not tested yet';

  const audioSummary = audioResult
    ? `${audioResult.durationSec.toFixed(1)}s, ${formatBytes(audioResult.sizeBytes)}, ${audioResult.mimeType}`
    : 'Not tested yet';

  const pushSummary = pushResult
    ? `Permission: ${pushResult.permission}, Local: ${pushResult.localTested ? 'yes' : 'no'}, Remote: ${pushResult.remoteSubscribed ? 'yes' : 'no'}`
    : 'Not tested yet';

  const buildReport = () => {
    const lines = [
      'Kristance Step 0 Test Report',
      `Mode: ${env.isStandalone ? 'Home Screen (standalone)' : 'Browser tab'}`,
      `iOS device: ${env.isIOS ? 'Yes' : 'No'}`,
      `Capabilities: MediaRecorder=${env.hasMediaRecorder}, Notification=${env.hasNotificationAPI}, PushManager=${env.hasPushManager}, ShareFiles=${env.hasWebShareFiles}`,
      `Video: ${videoSummary}`,
      `Audio: ${audioSummary}`,
      `Push: ${pushSummary}`,
      `User-Agent: ${env.userAgent}`,
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    const text = buildReport();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy your test report:', text);
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">4. Test Summary</h2>
          <p className="card-desc">
            After running the checks above, tap below and paste the summary into chat.
          </p>
        </div>
      </div>

      <ul className="diag-list">
        <li className="diag-row">
          <span className="diag-key">App mode</span>
          <span className="diag-val">{env.isStandalone ? 'Home Screen' : 'Browser tab'}</span>
        </li>
        <li className="diag-row">
          <span className="diag-key">Device</span>
          <span className="diag-val">{env.isIOS ? 'iPhone / iPad' : 'Non-iOS browser'}</span>
        </li>
        <li className="diag-row">
          <span className="diag-key">Video</span>
          <span className="diag-val">
            {videoResult
              ? `${formatBytes(videoResult.sizeBytes)} · ${videoResult.durationSec.toFixed(1)}s`
              : 'Not tested'}
          </span>
        </li>
        <li className="diag-row">
          <span className="diag-key">Audio</span>
          <span className="diag-val">
            {audioResult
              ? `${formatBytes(audioResult.sizeBytes)} · ${audioResult.durationSec.toFixed(1)}s`
              : 'Not tested'}
          </span>
        </li>
        <li className="diag-row">
          <span className="diag-key">Push</span>
          <span className="diag-val">
            {pushResult
              ? `${pushResult.permission}${pushResult.localTested ? ' · local OK' : ''}${pushResult.remoteSubscribed ? ' · APNs OK' : ''}`
              : 'Not tested'}
          </span>
        </li>
      </ul>

      <button type="button" className="btn btn-primary btn-full" onClick={() => void handleCopy()}>
        {copied ? 'Copied Test Report!' : 'Copy Test Report'}
      </button>
    </section>
  );
}
