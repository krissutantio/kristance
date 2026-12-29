/* Kristance Service Worker — Step 0 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let title = 'Kristance';
  let body = 'Time for a quick moment';
  let tag = 'kristance-prompt';

  if (event.data) {
    try {
      const payload = event.data.json();
      if (payload && typeof payload.title === 'string' && payload.title.trim()) {
        title = payload.title.trim();
      }
      if (payload && typeof payload.body === 'string' && payload.body.trim()) {
        body = payload.body.trim();
      }
      if (payload && typeof payload.tag === 'string' && payload.tag.trim()) {
        tag = payload.tag.trim();
      }
    } catch {
      const text = event.data.text();
      if (text && text.trim()) {
        body = text.trim();
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      renotify: Boolean(tag),
      data: { url: '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    }),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'LOCAL_TEST_NOTIFICATION') return;

  const delayMs = typeof data.delayMs === 'number' && data.delayMs > 0 ? data.delayMs : 0;
  const title = typeof data.title === 'string' && data.title.trim() ? data.title : 'Kristance';
  const body =
    typeof data.body === 'string' && data.body.trim()
      ? data.body
      : 'Lock-screen notification check worked!';

  event.waitUntil(
    new Promise((resolve) => {
      setTimeout(() => {
        self.registration
          .showNotification(title, {
            body,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            tag: 'kristance-local-test',
          })
          .finally(resolve);
      }, delayMs);
    }),
  );
});
