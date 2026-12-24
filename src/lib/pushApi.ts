import { requestNotificationPermission, subscribeToRemotePush } from './push';
import { registerServiceWorker } from './pwa';
import { supabase } from './supabase';

export async function savePushSubscriptionToServer(
  userId: string,
  subJson: PushSubscriptionJSON,
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const endpoint = subJson.endpoint;
  const p256dh = subJson.keys?.p256dh;
  const auth = subJson.keys?.auth;
  if (!endpoint || !p256dh || !auth) {
    throw new Error('Browser returned an incomplete push subscription.');
  }

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint,
      p256dh,
      auth,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,endpoint' },
  );
  if (error) throw error;
}

export async function removePushSubscriptionFromServer(
  userId: string,
  endpoint: string,
): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', userId)
    .eq('endpoint', endpoint);
}

export async function getLocalPushEndpoint(): Promise<string | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    return existing?.endpoint ?? null;
  } catch {
    return null;
  }
}

export async function syncCurrentPushSubscription(userId: string): Promise<void> {
  if (!supabase) return;
  const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();
  if (!vapidPublicKey) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const reg = await registerServiceWorker();
    if (!reg || !reg.pushManager) return;
    const existing = await reg.pushManager.getSubscription();
    if (!existing) return;
    await savePushSubscriptionToServer(userId, existing.toJSON());
  } catch {
    // Best-effort silent refresh only
  }
}

export async function enablePromptsOnThisDevice(userId: string): Promise<string> {
  const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim();
  if (!vapidPublicKey) {
    throw new Error(
      'VITE_VAPID_PUBLIC_KEY is not set in Cloudflare Pages yet. Follow docs/SETUP.md (Step 3) to add your public VAPID key first.',
    );
  }

  const permission = await requestNotificationPermission();
  if (permission !== 'granted') {
    throw new Error(
      'Notifications were not allowed. Enable them in iPhone Settings → Kristance → Notifications.',
    );
  }

  const reg = await registerServiceWorker();
  if (!reg) {
    throw new Error('Service worker is unavailable in this view.');
  }

  const subJson = await subscribeToRemotePush(reg, vapidPublicKey);
  await savePushSubscriptionToServer(userId, subJson);
  return subJson.endpoint ?? '';
}

export interface TestPushResult {
  sent: number;
  failed: number;
  pruned: number;
}

export async function sendRealTestPush(): Promise<TestPushResult> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke('kristance-scheduler', {
    body: { action: 'test_me' },
  });

  if (error) {
    throw error;
  }

  const result = data as { ok?: boolean; error?: string; sent?: number; failed?: number; pruned?: number };
  if (result?.error) {
    throw new Error(result.error);
  }

  return {
    sent: result?.sent ?? 0,
    failed: result?.failed ?? 0,
    pruned: result?.pruned ?? 0,
  };
}
