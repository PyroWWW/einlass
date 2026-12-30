// Läuft im Hintergrund: zeigt Mitteilungen und hält die App offline bereit.
const HUELLE = 'einlass-huelle-1', WAPPEN = 'einlass-wappen-1', GERAET = 'einlass-geraet';
const DATEIEN = ['/', '/app.css', '/app.js', '/geraet.js', '/huelle.js', '/wappen.js', '/tor.js', '/gemeinsam/regeln.js', '/gemeinsam/zeit.js', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(HUELLE).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => ![HUELLE, WAPPEN, GERAET].includes(x)).map(x => caches.delete(x)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(u.pathname.startsWith('/wappen/') ? wappen(e.request) : huelle(e.request));
});
async function wappen(r) {
  const c = await caches.open(WAPPEN), da = await c.match(r); if (da) return da;
  const n = await fetch(r); if (n.ok) await c.put(r, n.clone()); return n;
}
/** Netz zuerst, damit Aktualisierungen sofort ankommen. Bei schlechtem Netz nach 3 Sekunden der gespeicherte Stand. */
async function huelle(r) {
  const c = await caches.open(HUELLE), k = r.mode === 'navigate' ? '/' : r;
  const netz = fetch(r).then(async n => { if (n.ok) await c.put(k, n.clone()); return n; });
  const da = await c.match(k); if (!da) return netz;
  return Promise.race([netz.catch(() => da), new Promise(z => setTimeout(() => z(da), 3000))]);
}

const ablage = async (k, v) => { const c = await caches.open(GERAET); if (v === undefined) { const r = await c.match('/' + k); return r ? r.json() : null; } await c.put('/' + k, new Response(JSON.stringify(v))); };
const fenster = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { /* lieber eine schlichte Mitteilung als keine */ }
  e.waitUntil((async () => {
    if (d.art === 'dran' || d.art === 'start') for (const n of await self.registration.getNotifications()) if (n.data?.spiel === d.spiel) n.close();
    await self.registration.showNotification(d.titel || 'Einlass', { body: d.text || 'Es gibt Neuigkeiten zum Ticketverkauf.', tag: d.tag, icon: '/icons/icon-192.png', lang: 'de', data: d });
    await ablage('ankunft', Date.now());
    for (const c of await fenster()) c.postMessage({ art: 'ankunft', test: d.art === 'test' });
  })());
});
self.addEventListener('notificationclick', e => {
  const d = e.notification.data ?? {}; e.notification.close();
  e.waitUntil((async () => {
    const ziel = d.spiele?.length === 1 ? '/?spiel=' + d.spiel : '/', w = await fenster();
    const auf = w.length ? w[0].focus().then(c => (c ?? w[0]).postMessage({ art: 'oeffne', spiel: d.spiele?.length === 1 ? d.spiel : null })) : self.clients.openWindow(ziel);
    const token = await ablage('token'), los = d.start && token && fetch('/api/gesehen', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ spiele: d.spiele }) }).catch(() => {});
    for (const n of await self.registration.getNotifications()) if (n.data?.start && d.spiele?.includes(n.data.spiel)) n.close();
    await Promise.all([auf, los]);
  })());
});
self.addEventListener('pushsubscriptionchange', e => e.waitUntil((async () => {
  const token = await ablage('token'), alt = e.oldSubscription; if (!token) return;
  const abo = e.newSubscription ?? (alt && await self.registration.pushManager.subscribe(alt.options)); if (!abo) return;
  await fetch('/api/geraet', { method: 'PUT', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ abo }) });
})()));
