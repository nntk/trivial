/* Trivial PWA Service Worker (version hash stamped at build time by vite.config.ts). */
const CACHE_NAME = 'trivial-pwa-__TRIVIAL_BUILD_HASH__';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon-180.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)))
    )
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('trivial-pwa-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Pass cross-origin requests (e.g. BYOK AI Tutor APIs) straight through to the network.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request, { cache: 'no-cache' });
          if (response && response.ok) {
            cache.put('./index.html', response.clone());
          }
          return response;
        } catch (_err) {
          return (
            (await cache.match(request)) ||
            (await cache.match('./index.html')) ||
            (await cache.match('./'))
          );
        }
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return response;
      } catch (_err) {
        return new Response('', { status: 503, statusText: 'Offline' });
      }
    })
  );
});

/* Zero-backend spaced-repetition background check (Android Periodic Background Sync) */
const PWA_IDB_NAME = 'trivial-pwa-meta';
const PWA_IDB_STORE = 'kv';
const PWA_IDB_KEY = 'srsSchedule';

function openPwaMetaDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PWA_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PWA_IDB_STORE)) {
        db.createObjectStore(PWA_IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readSrsSchedule() {
  try {
    const db = await openPwaMetaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(PWA_IDB_STORE, 'readonly');
      const req = tx.objectStore(PWA_IDB_STORE).get(PWA_IDB_KEY);
      let result = null;
      req.onsuccess = () => {
        result = req.result || null;
      };
      req.onerror = () => {
        result = null;
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onerror = () => {
        db.close();
        resolve(null);
      };
      tx.onabort = () => {
        db.close();
        resolve(null);
      };
    });
  } catch (_err) {
    return null;
  }
}

async function writeSrsSchedule(record) {
  try {
    const db = await openPwaMetaDb();
    await new Promise((resolve) => {
      const tx = db.transaction(PWA_IDB_STORE, 'readwrite');
      tx.objectStore(PWA_IDB_STORE).put(record, PWA_IDB_KEY);
      const finish = () => {
        db.close();
        resolve();
      };
      tx.oncomplete = finish;
      tx.onerror = finish;
      tx.onabort = finish;
    });
  } catch (_err) {
    // Ignore storage errors in background worker
  }
}

function getLocalTodayKey(now) {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag !== 'trivial-srs-check') return;
  event.waitUntil(
    (async () => {
      const schedule = await readSrsSchedule();
      if (!schedule || !Array.isArray(schedule.upcomingTimestamps)) return;

      const now = Date.now();
      const dueCount = schedule.upcomingTimestamps.filter((ts) => ts <= now).length;

      if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
        try {
          if (dueCount > 0) await self.navigator.setAppBadge(dueCount);
          else if (typeof self.navigator.clearAppBadge === 'function') {
            await self.navigator.clearAppBadge();
          }
        } catch (_e) {}
      }

      const todayKey = getLocalTodayKey(now);
      const currentHour = new Date(now).getHours();
      if (
        schedule.reminderEnabled &&
        dueCount > 0 &&
        currentHour >= (schedule.reminderHour ?? 18) &&
        schedule.lastNotifiedDay !== todayKey &&
        self.Notification &&
        self.Notification.permission === 'granted'
      ) {
        const title = schedule.notifTitle || 'Trivial — Reviews Due';
        const body = (schedule.notifBodyTemplate || '{count} spaced-repetition items are ready for review.').replace(
          '{count}',
          String(dueCount)
        );
        await self.registration.showNotification(title, {
          body,
          icon: './icons/icon-192.png',
          badge: './icons/icon-192.png',
          tag: 'trivial-srs-due',
          data: { url: './?view=exercises&onlyDue=1' }
        });
        await writeSrsSchedule({ ...schedule, lastNotifiedDay: todayKey });
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || './?view=exercises&onlyDue=1';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          await client.focus().catch(() => {});
          if ('navigate' in client) {
            await client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
