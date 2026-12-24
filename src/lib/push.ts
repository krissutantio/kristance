export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const trimmed = base64String.trim();
  const padding = '='.repeat((4 - (trimmed.length % 4)) % 4);
  const base64 = (trimmed + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) {
    throw new Error('Notifications are not available in this browser view.');
  }
  return Notification.requestPermission();
}

export interface LocalNotificationOptions {
  delayMs?: number;
  title: string;
  body: string;
}

export async function sendLocalNotification(
  reg: ServiceWorkerRegistration,
  options: LocalNotificationOptions,
): Promise<void> {
  const delayMs = options.delayMs ?? 0;

  if (delayMs <= 0) {
    await reg.showNotification(options.title, {
      body: options.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'kristance-local-test',
    });
    return;
  }

  const target = reg.active ?? navigator.serviceWorker.controller;
  if (target) {
    target.postMessage({
      type: 'LOCAL_TEST_NOTIFICATION',
      delayMs,
      title: options.title,
      body: options.body,
    });
    return;
  }

  await new Promise<void>((resolve) => {
    setTimeout(() => {
      void reg
        .showNotification(options.title, {
          body: options.body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: 'kristance-local-test',
        })
        .finally(resolve);
    }, delayMs);
  });
}

function byteArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export async function subscribeToRemotePush(
  reg: ServiceWorkerRegistration,
  vapidPublicKey: string,
  forceResubscribe = false,
): Promise<PushSubscriptionJSON> {
  const cleanedKey = vapidPublicKey.trim();
  if (!cleanedKey) {
    throw new Error('Please paste a public VAPID key first.');
  }

  const expectedKeyBytes = urlBase64ToUint8Array(cleanedKey);
  const existing = await reg.pushManager.getSubscription();

  if (existing) {
    const currentKeyBuf = existing.options?.applicationServerKey;
    const keysMatch = currentKeyBuf
      ? byteArraysEqual(new Uint8Array(currentKeyBuf), expectedKeyBytes)
      : false;

    if (!forceResubscribe && keysMatch) {
      return existing.toJSON();
    }

    try {
      await existing.unsubscribe();
    } catch {
      // Proceed to subscribe cleanly even if old unsubscribe fails
    }
  }

  const subscription = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: expectedKeyBytes,
  });
  return subscription.toJSON();
}
