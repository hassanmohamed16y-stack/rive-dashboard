/* RIVÉ admin service worker: notifications, app badge, offline page.
 * Data (orders, customers...) is never cached: the app always shows live data. */
const VERSION = 'rive-admin-v1';
const SHELL_CACHE = `${VERSION}-shell`;
const SHELL_FILES = ['/offline.html', '/icons/icon-192.png', '/icons/badge-96.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Page loads: network first; when offline show the offline page. Everything else goes to the network.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  event.respondWith(
    fetch(request).catch(() => caches.match('/offline.html').then((r) => r || Response.error())),
  );
});

function setBadge(count) {
  try {
    if (typeof count !== 'number') return;
    if (count > 0 && self.navigator.setAppBadge) self.navigator.setAppBadge(count);
    else if (self.navigator.clearAppBadge) self.navigator.clearAppBadge();
  } catch {
    /* badges are optional */
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'RIVÉ', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'RIVÉ';
  const options = {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    dir: 'rtl',
    lang: 'ar',
    tag: data.id ? String(data.id) : undefined,
    timestamp: data.ts || Date.now(),
    renotify: false,
    requireInteraction: data.level === 'critical',
    silent: false,
    vibrate: data.level === 'critical' ? [200, 100, 200, 100, 200] : [120, 60, 120],
    data: { url: data.url || '/dashboard', kind: data.kind || '' },
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      Promise.resolve(setBadge(data.badge)),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'rive-push', payload: data }));
      }),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/dashboard', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          client.postMessage({ type: 'rive-navigate', url: target.pathname + target.search });
          return client.focus();
        }
      }
      return self.clients.openWindow(target.href);
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'rive-badge') setBadge(event.data.count);
});
