/* Makes Buzzed open without a connection. Online, the newest files win; offline or on a very slow connection, the saved
   copy is used. Quizzes and scores are not here: they live in localStorage. FILES is filled in by scripts/finish.mjs. */
const CACHE = '__CACHE__';
const FILES = __FILES__;
const KEEP = 3; // Older versions kept, so a page from just before an update still finds its styles.

addEventListener('install', e => {
  e.waitUntil(save().then(() => skipWaiting()));
});
async function save() {
  const c = await caches.open(CACHE);
  await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  // Just after an update Cloudflare can still hand out the last version's pages. Never save those: fail, and the browser tries again later.
  for (const f of FILES.filter(f => f.endsWith('/'))) {
    const needs = (await (await c.match(f)).text()).match(/\/_next\/static\/[^"'\\ )]+/g) ?? [];
    if (needs.some(n => !FILES.includes(n.split('?')[0]))) { await caches.delete(CACHE); throw new Error('The update is still arriving'); }
  }
}
addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('buzzed-') && k !== CACHE).slice(0, -KEEP + 1).map(k => caches.delete(k)))).then(() => clients.claim()));
});
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/_next/static/')) e.respondWith(caches.match(url.pathname).then(r => r ?? fetch(e.request)));
  else if (FILES.includes(url.pathname)) e.respondWith(answer(e, url.pathname));
});

async function answer(e, path) {
  const cache = await caches.open(CACHE), saved = await cache.match(path);
  const fresh = fetch(e.request).then(async r => { if (r.ok && !r.redirected) await cache.put(path, r.clone()); return r; });
  if (!saved) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return Promise.race([fresh.then(r => (r.ok ? r : saved), () => saved), new Promise(done => setTimeout(done, 3000, saved))]);
}
