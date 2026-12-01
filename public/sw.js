/* Ember service worker: push notifications while the app is closed, and
 * offline start plus instant repeat loads.
 *
 * Caching, deliberately simple and safe:
 *  • /_next/static/* is content-hashed and never changes: cache first.
 *  • Pages: network first, so a new deploy is there the moment you are
 *    online; the last copy of a page you have opened before when offline.
 *  • Icons, wallpapers, manifest: from the cache, refreshed in the background.
 *  • /api/* and other origins are never touched. All data lives on the
 *    device anyway; the HTML holds none of it.
 * Bump VERSION to throw every cache away on the next visit.
 */
const VERSION = "ember-v1";
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const LIMIT = { [STATIC]: 400, [PAGES]: 40, [ASSETS]: 60 };

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("ember-") && !k.startsWith(`${VERSION}-`)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

/** keeps a cache from growing forever: the oldest entries go first */
async function trim(name) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  const extra = keys.length - LIMIT[name];
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
}

async function put(name, request, response) {
  if (!response || !response.ok || response.type === "opaque") return;
  const cache = await caches.open(name);
  await cache.put(request, response);
  await trim(name);
}

async function cacheFirst(event) {
  const hit = await caches.match(event.request);
  if (hit) return hit;
  const response = await fetch(event.request);
  event.waitUntil(put(STATIC, event.request, response.clone()));
  return response;
}

async function networkFirst(event) {
  try {
    const response = await fetch(event.request);
    event.waitUntil(put(PAGES, event.request, response.clone()));
    return response;
  } catch (err) {
    const hit = await caches.match(event.request, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(event) {
  const hit = await caches.match(event.request);
  const fresh = fetch(event.request)
    .then((response) => {
      event.waitUntil(put(ASSETS, event.request, response.clone()));
      return response;
    })
    .catch(() => hit);
  return hit || fresh;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirst(event));
  } else if (/\.(png|jpe?g|webp|avif|svg|ico|webmanifest)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(event));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Ember", body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "Ember";
  const options = {
    body: data.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || "ember",
    // a fresh ping for the same tag replaces the old one instead of stacking
    renotify: !!data.tag,
    data: { url: data.url || "/" },
    vibrate: [40, 60, 40],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      // focus an open Ember window if there is one, otherwise open a new one
      for (const client of clients) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
