/* Makes Buzzed open without a connection. Online, the newest files win; offline or on a very slow connection, the saved
   copy is used. Quizzes and scores are not here: they live in localStorage. FILES is filled in by scripts/finish.mjs. */
const CACHE = '__CACHE__';
const FILES = __FILES__;

addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting()));
});
addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim()));
});
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method === 'GET' && url.origin === location.origin && FILES.includes(url.pathname)) e.respondWith(answer(e, url.pathname));
});

async function answer(e, path) {
  const cache = await caches.open(CACHE), saved = await cache.match(path);
  // These have their contents' hash in their name, so a saved one is never out of date.
  if (saved && path.startsWith('/_next/static/')) return saved;
  const fresh = fetch(e.request).then(async r => { if (r.ok && !r.redirected) await cache.put(path, r.clone()); return r; });
  if (!saved) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return Promise.race([fresh.then(r => (r.ok ? r : saved), () => saved), new Promise(done => setTimeout(done, 3000, saved))]);
}
