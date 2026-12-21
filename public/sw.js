// HaalChaal service worker: shows family alerts sent by web push, and opens Today
// when one is tapped. Served from the site's base path (/haalchaal/), so its scope
// covers the whole app. It caches nothing: the app always loads fresh.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let alert = {};
  try {
    alert = event.data ? event.data.json() : {};
  } catch {
    alert = {};
  }
  event.waitUntil(
    self.registration.showNotification(alert.title || 'HaalChaal', {
      body: alert.body || 'A new alert about your parent. Open HaalChaal to see it.',
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: alert.id || undefined,
      requireInteraction: !!alert.urgent,
      data: { url: alert.url || 'family' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || 'family', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      if (!open) return self.clients.openWindow(url);
      return open.focus().then((w) => (w && 'navigate' in w ? w.navigate(url) : w));
    }),
  );
});
