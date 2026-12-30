// Wappen gleich groß wirken lassen: Rand abschneiden und nach Fläche statt nach Kantenlänge skalieren.
const fertig = new Map(), laeuft = new Set();
const ersatz = n => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#8883"/><text x="50" y="62" font-family="-apple-system,sans-serif" font-size="34" font-weight="600" text-anchor="middle" fill="#888">${n.match(/[\p{L}\p{N}]/u)?.[0] ?? ''}</text></svg>`);
export function wappen(id, name, kurz) {
  if (!fertig.has(id) && !laeuft.has(id)) { laeuft.add(id); bereite(id).catch(() => { setTimeout(() => laeuft.delete(id), 30000); return ersatz(kurz); }).then(u => { if (!u.startsWith('data:')) fertig.set(id, u); document.querySelectorAll(`img[data-w="${id}"]`).forEach(i => { i.src = u; }); }); }
  return `<img data-w="${id}"${fertig.has(id) ? ` src="${fertig.get(id)}"` : ''} alt="Wappen ${name}" width="112" height="112">`;
}
async function bereite(id) {
  const adresse = '/wappen/' + id, b = new Image(); b.src = adresse; await b.decode();
  if ('caches' in window) caches.open('einlass-wappen-1').then(async c => await c.match(adresse) || c.add(adresse)).catch(() => {}); // auch offline da
  const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const bw = b.naturalWidth || 600, bh = b.naturalHeight || 600, k = 600 / Math.max(bw, bh), w = Math.round(bw * k), h = Math.round(bh * k), c = leinwand(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(b, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; let l = w, o = h, r = 0, u = 0;
  for (let i = 0, p = 3; p < d.length; i++, p += 4) if (d[p] > 16) { const q = i % w, y = (i - q) / w; if (q < l) l = q; if (q > r) r = q; if (y < o) o = y; if (y > u) u = y; }
  const W = r - l + 1, H = u - o + 1; if (W < 2 || H < 2) throw new Error('leer');
  const s = Math.min(320 / Math.sqrt(W * H), 380 / Math.max(W, H)), z = leinwand(400, 400), y = z.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, l, o, W, H, 200 - W * s / 2, 200 - H * s / 2, W * s, H * s);
  return URL.createObjectURL(await new Promise((ja, nein) => z.toBlob(q => q ? ja(q) : nein(new Error('leer')))));
}
