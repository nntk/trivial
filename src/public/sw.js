/* Trivial PWA Service Worker (version hash stamped at build time by vite.config.ts). */
const CACHE_NAME = 'trivial-pwa-__TRIVIAL_BUILD_HASH__';
const ASSET_CACHE_NAME = 'trivial-assets-v1';

/* Precache core app shell, default DE bundles, fonts & icons (stamped at build time by vite.config.ts). */
const PRECACHE_URLS = __TRIVIAL_PRECACHE_URLS__;
/* All current emitted asset URLs incl. optional non-DE locale chunks (stamped at build time by vite.config.ts). */
const VALID_ASSET_URLS = new Set(__TRIVIAL_VALID_ASSETS__);

const IMMUTABLE_ASSET_RE = /^\.\/assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2)$/;
const MUTABLE_SHELL_URLS = new Set(['./theme-init.js', './manifest.webmanifest']);

function isImmutableAsset(url) {
  return IMMUTABLE_ASSET_RE.test(url);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(CACHE_NAME);
      const assetCache = await caches.open(ASSET_CACHE_NAME);
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          if (isImmutableAsset(url)) {
            const existing = await assetCache.match(url);
            if (existing) return;
            await assetCache.add(url);
          } else {
            // Bypass browser HTTP cache for unhashed shell files so a stale index.html never poisons a new SW.
            const res = await fetch(new Request(url, { cache: 'reload' }));
            if (!res || !res.ok || res.redirected) {
              throw new Error(`Failed to precache ${url} (${res ? res.status : 'no response'})`);
            }
            await shellCache.put(url, res);
          }
        })
      );
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          // Delete obsolete versioned shell caches while preserving `trivial-assets-v1` so
          // unreloaded sibling tabs never hit missing hashed lazy chunks mid-session.
          .filter((key) => key.startsWith('trivial-pwa-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();

      // Prune stale hashed assets from previous deploys only when at most 1 window in this app scope is open
      // so sibling tabs still running an older build never hit missing lazy chunks.
      const scope = self.registration.scope;
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const scopedClients = clients.filter(
        (c) => typeof c.url === 'string' && c.url.startsWith(scope)
      );
      if (scopedClients.length <= 1) {
        const assetCache = await caches.open(ASSET_CACHE_NAME);
        const requests = await assetCache.keys();
        await Promise.all(
          requests.map((req) => {
            const url = new URL(req.url);
            if (!url.href.startsWith(scope)) return Promise.resolve(false);
            const rel = `./${url.href.slice(scope.length).split(/[?#]/)[0]}`;
            if (isImmutableAsset(rel) && !VALID_ASSET_URLS.has(rel)) {
              return assetCache.delete(req);
            }
            return Promise.resolve(false);
          })
        );
      }
    })()
  );
});

async function fetchWithTimeout(request, options, timeoutMs) {
  if (typeof AbortController === 'undefined') {
    return fetch(request, options);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Pass cross-origin requests (e.g. BYOK AI Tutor APIs) or out-of-scope paths straight through.
  if (url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetchWithTimeout(request, { cache: 'no-cache' }, 4000);
          if (response && response.ok && !response.redirected) {
            // Do NOT overwrite CACHE_NAME's precached `./index.html` here: keeping the offline
            // fallback strictly paired with PRECACHE_URLS prevents Build B's HTML from referencing
            // lazy chunks that Build A's SW never precached.
            return response;
          }
          if (response && response.status >= 500) {
            const fallback = (await cache.match('./index.html')) || (await cache.match(request));
            if (fallback) return fallback;
          }
          return response;
        } catch (_err) {
          return (
            (await cache.match('./index.html')) ||
            (await cache.match(request)) ||
            new Response('Offline — please reconnect to load Trivial.', {
              status: 503,
              statusText: 'Offline',
              headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            })
          );
        }
      })
    );
    return;
  }

  event.respondWith(
    (async () => {
      const relPath = `.${url.pathname.slice(new URL(self.registration.scope).pathname.length - 1)}`;
      if (MUTABLE_SHELL_URLS.has(relPath)) {
        const shellCache = await caches.open(CACHE_NAME);
        try {
          const response = await fetchWithTimeout(request, { cache: 'no-cache' }, 2500);
          if (response && response.ok && !response.redirected) {
            return response;
          }
        } catch (_err) {
          // Fall back to precached shell copy below
        }
        const cachedShell = (await shellCache.match(request)) || (await caches.match(request));
        if (cachedShell) return cachedShell;
        return new Response('', { status: 503, statusText: 'Offline' });
      }
      const useImmutable = isImmutableAsset(relPath);
      const primaryCache = await caches.open(useImmutable ? ASSET_CACHE_NAME : CACHE_NAME);
      const cached = (await primaryCache.match(request)) || (await caches.match(request));
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response && response.ok && !response.redirected && response.type === 'basic') {
          primaryCache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch (_err) {
        return new Response('', { status: 503, statusText: 'Offline' });
      }
    })()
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

async function markSrsNotifiedToday(todayKey) {
  try {
    const db = await openPwaMetaDb();
    await new Promise((resolve) => {
      const tx = db.transaction(PWA_IDB_STORE, 'readwrite');
      const store = tx.objectStore(PWA_IDB_STORE);
      const getReq = store.get(PWA_IDB_KEY);
      getReq.onsuccess = () => {
        const latest = getReq.result;
        if (latest && typeof latest === 'object') {
          store.put({ ...latest, lastNotifiedDay: todayKey }, PWA_IDB_KEY);
        }
      };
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
          badge: './icons/badge-monochrome.svg',
          tag: 'trivial-srs-due',
          data: { url: './?view=exercises&onlyDue=1' }
        });
        await markSrsNotifiedToday(todayKey);
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawTarget =
    (event.notification.data && event.notification.data.url) || './?view=exercises&onlyDue=1';
  const scope = self.registration.scope;
  const resolved = new URL(rawTarget, scope);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      // Only focus/message windows belonging to THIS app scope (avoids hijacking sibling GitHub Pages repos).
      for (const client of clients) {
        if (typeof client.url === 'string' && client.url.startsWith(scope) && 'focus' in client) {
          await client.focus().catch(() => {});
          // Post in-app navigation signal instead of forcing a full reload that could wipe active exams/bosses.
          client.postMessage({ type: 'TRIVIAL_NAVIGATE', search: resolved.search });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(resolved.href);
      }
    })
  );
});
