// Bewegung und Bedienung: weicher Abgleich, Sheets zum Wegwischen, Übergang zur Spielseite.
export const $ = (s, r = document) => r.querySelector(s);
export const ruhe = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const EASE = 'cubic-bezier(.22,1,.36,1)';
export const go = (el, k, d = 420) => el.animate(k, { duration: ruhe() ? 1 : d, easing: EASE, fill: 'both' }).finished.catch(() => {});
export const sauber = el => el.getAnimations().forEach(a => a.cancel());

/** Gleicht nur Unterschiede ab, damit Schalter weich bleiben und nichts flackert */
export function morph(el, html) { const t = document.createElement('template'); t.innerHTML = html; gleiche(el, t.content); }
function gleiche(a, b) {
  const x = [...a.childNodes], y = [...b.childNodes];
  y.forEach((n, i) => {
    const o = x[i]; if (!o) return a.append(n);
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) return o.replaceWith(n);
    if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
    if (o.hasAttribute('data-fest') && n.getAttribute('data-fest') === o.getAttribute('data-fest')) return;
    for (const k of [...o.attributes]) if (!n.hasAttribute(k.name) && !(k.name === 'src' && o.dataset.w === n.dataset.w)) o.removeAttribute(k.name);
    for (const k of [...n.attributes]) if (o.getAttribute(k.name) !== k.value) o.setAttribute(k.name, k.value);
    if (o.nodeName === 'INPUT' && document.activeElement !== o) o.value = n.getAttribute('value');
    gleiche(o, n);
  });
  x.slice(y.length).forEach(n => n.remove());
}

/* ---------- Sheets ---------- */
export const stapel = [];
export function sheet(titel, zeichne) {
  const L = document.createElement('div'); L.className = 'layer';
  L.innerHTML = `<div class="dim"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${titel}"><div class="grab"><div><h2>${titel}</h2><button class="txt" data-a="close">Fertig</button></div></div><div class="body"></div></div>`;
  const s = $('.sheet', L), b = $('.body', L), dim = $('.dim', L), o = { L, s, b, dim, zurueck: document.activeElement, zeichne: () => morph(b, zeichne()) };
  o.zeichne(); $('#sheets').append(L); stapel.push(o); dim.onclick = () => closeSheet();
  if (ruhe()) { go(s, [{ opacity: 0 }, { opacity: 1 }]); dim.style.opacity = .4; } else { go(dim, [{ opacity: 0 }, { opacity: .4 }]); go(s, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 460); }
  $('[data-a=close]', s).focus({ preventScroll: true });
  let y0 = null, x0, dy = 0, t0, zieht = false;
  const an = (e, x, y) => { if (e.target.closest('.wheel,input')) return; y0 = y; x0 = x; t0 = performance.now(); dy = 0; zieht = false; };
  const zug = (e, x, y) => {
    if (y0 == null) return; const d = y - y0;
    if (!zieht) { if (Math.abs(d) < 6 && Math.abs(x - x0) < 6) return; if (d < 0 || (e.target.closest?.('.body') && b.scrollTop > 0) || Math.abs(x - x0) > Math.abs(d)) { y0 = null; return; } zieht = true; sauber(s); sauber(dim); }
    if (e.cancelable) e.preventDefault(); dy = Math.max(0, d); s.style.transform = `translateY(${dy}px)`; dim.style.opacity = .4 * (1 - dy / s.offsetHeight);
  };
  const los = () => {
    if (y0 == null || !zieht) { y0 = null; return; } y0 = null; const v = dy / (performance.now() - t0);
    if (dy > s.offsetHeight * .35 || (v > .5 && dy > 30)) return closeSheet(dy);
    const f = dy, h = Number(dim.style.opacity); s.style.transform = ''; go(s, [{ transform: `translateY(${f}px)` }, { transform: 'none' }], 320); go(dim, [{ opacity: h }, { opacity: .4 }], 320);
  };
  s.addEventListener('touchstart', e => an(e, e.touches[0].clientX, e.touches[0].clientY), { passive: true }); s.addEventListener('touchmove', e => zug(e, e.touches[0].clientX, e.touches[0].clientY), { passive: false }); s.addEventListener('touchend', los); s.addEventListener('touchcancel', los);
  $('.grab', s).addEventListener('mousedown', e => { an(e, e.clientX, e.clientY); const m = v => zug(v, v.clientX, v.clientY), u = () => { los(); removeEventListener('mousemove', m); removeEventListener('mouseup', u); }; addEventListener('mousemove', m); addEventListener('mouseup', u); });
  return o;
}
export async function closeSheet(dy = 0) {
  const o = stapel.pop(); if (!o) return; o.zurueck?.focus?.({ preventScroll: true }); o.L.style.pointerEvents = 'none'; go(o.dim, [{ opacity: Number(getComputedStyle(o.dim).opacity) }, { opacity: 0 }], 260);
  await (ruhe() ? go(o.s, [{ opacity: 1 }, { opacity: 0 }], 150) : go(o.s, [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(100%)' }], 280)); o.L.remove();
}

/* ---------- Spielseite öffnen und schließen ---------- */
const app = $('#app'), home = $('#home'), seite = $('#game');
const rahmen = el => { const a = app.getBoundingClientRect(), r = el.getBoundingClientRect(); return `inset(${Math.max(0, r.top - a.top)}px ${Math.max(0, a.right - r.right)}px ${Math.max(0, a.bottom - r.bottom)}px ${Math.max(0, r.left - a.left)}px round 18px)`; };
const GANZ = 'inset(0px 0px 0px 0px round 0px)';
export async function aufgehen(el) {
  if (ruhe() || !el?.isConnected) { await go(seite, [{ opacity: 0 }, { opacity: 1 }], 200); return sauber(seite); }
  go(home, [{ transform: 'none' }, { transform: 'scale(.96)' }], 480);
  seite.querySelectorAll('.head,.count,.group,.pad,.foot').forEach((n, i) => n.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 90 + i * 40, easing: EASE, fill: 'backwards' }));
  const von = [...el.querySelectorAll('.duo img')]; // Wappen gleiten von der Karte an ihren Platz
  seite.querySelectorAll('.duo img').forEach((n, i) => { const z = n.getBoundingClientRect(), q = von[i]?.getBoundingClientRect(); n.animate(q ? [{ transform: `translate(${q.left + q.width / 2 - z.left - z.width / 2}px,${q.top + q.height / 2 - z.top - z.height / 2}px) scale(${q.width / z.width})` }, { transform: 'none' }] : [{ transform: 'translateY(16px) scale(.92)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: EASE, fill: 'backwards' }); });
  await go(seite, [{ clipPath: rahmen(el) }, { clipPath: GANZ }], 480); sauber(seite);
}
export async function zugehen(el, zug) {
  go(home, [{ transform: 'scale(.96)' }, { transform: 'none' }], 380).then(() => sauber(home));
  if (ruhe()) await go(seite, [{ opacity: 1 }, { opacity: 0 }], 150);
  else if (zug != null || !el) await go(seite, [{ transform: `translateX(${zug ?? 0}px)` }, { transform: 'translateX(100%)' }], 300);
  else await go(seite, [{ clipPath: GANZ, opacity: 1 }, { opacity: 1, offset: .7 }, { clipPath: rahmen(el), opacity: 0 }], 360);
  seite.hidden = true; seite.style.transform = ''; sauber(seite);
}
/** Vom linken Rand zurückwischen */
export function randwischen(zurueck) {
  let x0 = null, y0, dx = 0, zieht = false, t0;
  seite.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX - app.getBoundingClientRect().left < 32 ? t.clientX : null; y0 = t.clientY; dx = 0; zieht = false; t0 = performance.now(); }, { passive: true });
  seite.addEventListener('touchmove', e => { if (x0 == null) return; const t = e.touches[0]; dx = Math.max(0, t.clientX - x0); if (!zieht && dx < 8 && Math.abs(t.clientY - y0) > 8) { x0 = null; return; } if (dx > 8) zieht = true; if (zieht) { if (e.cancelable) e.preventDefault(); seite.style.transform = `translateX(${dx}px)`; } }, { passive: false });
  const los = () => { if (x0 == null || !zieht) { x0 = null; return; } x0 = null; if (dx > 120 || dx / (performance.now() - t0) > .5) zurueck(dx); else { seite.style.transform = ''; go(seite, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], 260).then(() => sauber(seite)); } };
  seite.addEventListener('touchend', los); seite.addEventListener('touchcancel', los);
}
