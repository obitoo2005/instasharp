/*
 * InstaSharp service worker.
 *
 * Caches the built app shell (HTML, JS, CSS, fonts, icons) on install so the
 * studio opens offline, and stores the FFmpeg core at runtime after the first
 * fetch so later sessions do not download 32 MB again. It never handles or
 * transmits video files: encoding stays inside the browser.
 */
const VERSION = 'v1';
const SHELL_CACHE = `instasharp-shell-${VERSION}`;
const RUNTIME_CACHE = `instasharp-runtime-${VERSION}`;

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function unique(values) {
  return [...new Set(values)];
}

async function fetchAndCache(cache, url) {
  try {
    const response = await fetch(new Request(url, { cache: 'reload' }));
    if (response && response.ok) await cache.put(url, response.clone());
    return response;
  } catch {
    return null;
  }
}

async function precache() {
  const cache = await caches.open(SHELL_CACHE);
  const shell = ['./', './manifest.webmanifest', './icon.svg', './icons/icon-192.png', './icons/icon-512.png'].map(
    scopeUrl,
  );
  await Promise.all(shell.map((url) => fetchAndCache(cache, url)));

  const indexUrl = scopeUrl('./index.html');
  const htmlResponse = await fetchAndCache(cache, indexUrl);
  if (!htmlResponse || !htmlResponse.ok) return;
  const html = await htmlResponse.text();

  const assets = new Set();
  const attrPattern = /(?:src|href)=["']([^"']*assets\/[^"']+)["']/g;
  let match;
  while ((match = attrPattern.exec(html))) {
    try {
      assets.add(new URL(match[1].replace(/^\.\//, ''), self.registration.scope).href);
    } catch {
      /* ignore malformed reference */
    }
  }

  const cssFiles = [];
  await Promise.all(
    [...assets].map(async (url) => {
      const response = await fetchAndCache(cache, url);
      if (url.endsWith('.css') && response && response.ok) {
        cssFiles.push({ url, text: await response.clone().text() });
      }
    }),
  );

  // Fonts referenced from the bundled CSS (url(./file.woff2)).
  const fontUrls = new Set();
  for (const css of cssFiles) {
    const fontPattern = /url\((["']?)([^)"']+\.(?:woff2?|ttf|otf))\1\)/g;
    let fontMatch;
    while ((fontMatch = fontPattern.exec(css.text))) {
      if (/^(?:data:|https?:)/i.test(fontMatch[2])) continue;
      try {
        fontUrls.add(new URL(fontMatch[2], css.url).href);
      } catch {
        /* ignore malformed reference */
      }
    }
  }
  await Promise.all([...fontUrls].map((url) => fetchAndCache(cache, url)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precache()
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('instasharp-') && key !== SHELL_CACHE && key !== RUNTIME_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request, fallbackUrl) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const runtime = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) runtime.put(request, response.clone()).catch(() => undefined);
    return response;
  } catch {
    const fallback = await caches.match(fallbackUrl || request);
    if (fallback) return fallback;
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) return response;
    throw new Error('Bad response');
  } catch {
    const cached = (await caches.match(scopeUrl('./index.html'))) || (await caches.match(scopeUrl('./')));
    if (cached) return cached;
    return new Response(
      '<!doctype html><meta charset="utf-8"><title>InstaSharp</title><body style="background:#070b14;color:#eef2f6;font-family:sans-serif;padding:40px"><h1>InstaSharp is offline</h1><p>Open the app once while online to store it for offline use.</p></body>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin && url.protocol !== 'blob:') return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // The 32 MB FFmpeg core: cache-first once fetched.
  if (url.pathname.includes('/ffmpeg/')) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Content-hashed bundles, fonts, icons and the manifest.
  if (url.pathname.includes('/assets/') || url.pathname.includes('/icons/') || /\.(?:svg|png|woff2?|webmanifest)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches
            .open(RUNTIME_CACHE)
            .then((cache) => cache.put(request, copy))
            .catch(() => undefined);
        }
        return response;
      })
      .catch(async () => (await caches.match(request)) || new Response('Offline', { status: 503 })),
  );
});
