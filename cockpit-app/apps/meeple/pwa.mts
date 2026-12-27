import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

/** Files the App needs offline besides the build's own output (they come from `public/`). */
const PUBLIC_FILES = [
  '/',
  '/manifest.json',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/maskable-icon-512x512.png',
];

/**
 * The service worker: caches every file of the build when it installs, so the App opens
 * offline after one visit. The cache name carries a hash of the file list, so a new build
 * installs next to the old one, takes over at once and deletes the old cache (only the
 * `meeple-` ones: the Narrator's downloaded games live in their own cache).
 * Pages (navigations) fall back to the cached shell when the network fails.
 */
function serviceWorkerSource(files: string[], cacheName: string): string {
  return `const CACHE = ${JSON.stringify(cacheName)};
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names
            .filter((n) => n.startsWith('meeple-') && n !== CACHE)
            .map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/', { cacheName: CACHE, ignoreVary: true })),
    );
    return;
  }
  event.respondWith(
    caches
      .match(request, { cacheName: CACHE, ignoreVary: true })
      .then((cached) => cached ?? fetch(request)),
  );
});
`;
}

/** Emits `sw.js` with the build's file list. Build only: the dev server has no service worker. */
export function serviceWorkerPlugin(): Plugin {
  return {
    name: 'meeple-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = [
        ...new Set([
          ...PUBLIC_FILES,
          ...Object.keys(bundle).map((name) => `/${name}`),
        ]),
      ].sort();
      const hash = createHash('sha256')
        .update(files.join('\n'))
        .digest('hex')
        .slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: serviceWorkerSource(files, `meeple-${hash}`),
      });
    },
  };
}
