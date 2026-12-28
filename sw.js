// Service worker mínimo: la app funciona sin conexión tras la primera visita. Los datos de usuario viven en IndexedDB, no aquí.
// Las llamadas a Gemini (otro origen) nunca se interceptan ni se cachean.
const C = 'session-studio-v3'
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['./', './manifest.webmanifest', './data/biblioteca.json']).catch(() => {})).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('session-studio') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin) return
  const red = fetch(r).then(res => { if (res.ok) caches.open(C).then(c => c.put(r, res.clone())); return res })
  e.respondWith(r.mode === 'navigate' ? red.catch(() => caches.match('./')) : u.pathname.endsWith('biblioteca.json') ? red.catch(() => caches.match(r)) : caches.match(r).then(h => h || red))
})
