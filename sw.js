// Keeps a copy of everything the app has loaded. The network always comes first, so updates show at once;
// the copy is used only when there is no connection.
const STORE = 'modelroom-1', FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, HOME = new URL('./', self.registration.scope).href;
const mine = url => FONTS.test(url) || (url.startsWith(HOME) && !url.slice(HOME.length).startsWith('api/'));
const save = async (key, res) => { try { await (await caches.open(STORE)).put(key, res); } catch { /* storage is full: carry on without */ } };

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('modelroom-') && k !== STORE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('message', e => e.waitUntil((async () => {
  const kept = await caches.open(STORE);
  await Promise.all([...new Set(e.data)].map(async u => { const url = new URL(u, HOME).href; if (!mine(url) || await kept.match(url)) return; try { const r = await fetch(url, FONTS.test(url) ? { mode: 'cors' } : {}); if (r.ok) await kept.put(url, r); } catch { /* next time */ } }));
})()));

self.addEventListener('fetch', e => {
  const { request: q } = e; if (q.method !== 'GET' || !mine(q.url)) return;
  const key = q.mode === 'navigate' ? HOME : q.url;
  e.respondWith((async () => {
    try {
      const r = await fetch(q);
      if (r.status === 200 || r.type === 'opaque') e.waitUntil(save(key, r.clone()));
      return r;
    } catch (err) { const old = await caches.match(key, { ignoreVary: true }); if (old) return old; throw err; }
  })());
});
