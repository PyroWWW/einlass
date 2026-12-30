// Alles, was dieses Gerät betrifft: Kennung, Einstellungen, Verbindung zum Server, Mitteilungen.
import { pruefe } from './gemeinsam/regeln.js';

const lies = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const merke = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* voller Speicher: weiter ohne */ } };
export const istApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const istIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const kannPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const G = {
  einst: pruefe(lies('einst')), stand: lies('stand'), geladen: false, offline: false,
  /** 'unmoeglich' | 'aus' | 'verboten' | 'aktiv' | 'weg' | 'pruefen' */
  push: 'pruefen', letzte: null, gesehen: {}, ungesichert: !!lies('ungesichert'), test: null,
};
let versatz = 0, melde = () => {};
export const jetzt = () => Date.now() + versatz;
export const beiAenderung = f => { melde = f; };

let token = lies('token');
if (!token) { token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); merke('token', token); }
if ('caches' in window) caches.open('einlass-geraet').then(c => c.put('/token', new Response(JSON.stringify(token)))).catch(() => {});
async function ruf(pfad, method = 'GET', body, extra) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch('/api/' + pfad, { method, headers: { authorization: 'Bearer ' + token, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body), signal: c.signal, ...extra });
    return { ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) };
  } finally { clearTimeout(t); }
}

/* ---------- Stand vom Server ---------- */
export async function lade() {
  try {
    const { ok, d } = await ruf('stand'); if (!ok || !Array.isArray(d.spiele)) throw new Error();
    versatz = Math.abs(d.jetzt - Date.now()) > 2000 ? d.jetzt - Date.now() : 0; // Uhr des iPhones geht falsch: Serverzeit nehmen
    G.stand = d; G.offline = false; merke('stand', d);
  } catch { G.offline = true; }
  G.geladen = true; melde(); if (!G.offline) await gleichePush();
}

/* ---------- Mitteilungen auf diesem Gerät ---------- */
const abo = async () => kannPush ? (await navigator.serviceWorker.ready).pushManager.getSubscription() : null;
const gleicherSchluessel = a => { const k = a.options?.applicationServerKey; return !k || btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === G.stand.schluessel; };
const uebernimm = d => { G.push = d.push === 'aktiv' ? 'aktiv' : 'weg'; G.letzte = Math.max(d.letzte ?? 0, G.letzte ?? 0) || null; G.gesehen = d.gesehen ?? {}; };
async function gleichePush() {
  if (!kannPush) G.push = 'unmoeglich';
  else if (Notification.permission === 'denied') G.push = 'verboten';
  else {
    try {
      const a = await abo();
      if (!a || Notification.permission !== 'granted') G.push = 'aus';
      else if (!gleicherSchluessel(a)) { await a.unsubscribe(); G.push = 'weg'; }
      else { const r = await ruf('geraet'); if (r.ok && !G.ungesichert && r.d.push === 'aktiv') uebernimm(r.d); else if (r.ok && r.d.push !== 'aktiv') uebernimm(r.d); else await sichere(); }
    } catch { /* offline: letzten Zustand stehen lassen */ }
  }
  melde();
}
/** Muss direkt aus einem Fingertipp heraus laufen, sonst fragt das iPhone nicht. */
export async function einschalten() {
  if (!kannPush || !G.stand) return;
  const e = await Notification.requestPermission();
  if (e !== 'granted') { G.push = e === 'denied' ? 'verboten' : 'aus'; return melde(); }
  G.push = 'pruefen'; melde();
  try {
    const m = (await navigator.serviceWorker.ready).pushManager, alt = await m.getSubscription(); if (alt) await alt.unsubscribe(); // nach einem Abbruch hilft nur eine frische Adresse
    await m.subscribe({ userVisibleOnly: true, applicationServerKey: G.stand.schluessel }); await sichere(); if (G.push !== 'aktiv') throw new Error();
  } catch { G.push = 'weg'; }
  melde();
}
async function sichere(extra) {
  const a = await abo(); if (!a) return;
  const r = await ruf('geraet', 'PUT', { einst: G.einst, abo: a.toJSON() }, extra); if (r.ok) { uebernimm(r.d); G.ungesichert = false; merke('ungesichert', false); }
}
let uhr;
/** Nach jeder Änderung: sofort auf dem Gerät merken, kurz danach zum Server */
export function einstellungGeaendert() {
  if (G.stand && G.geladen) for (const id of Object.keys(G.einst.spiele)) if (!G.stand.spiele.some(s => s.id === id)) delete G.einst.spiele[id];
  merke('einst', G.einst); if (G.push !== 'aktiv') return;
  G.ungesichert = true; merke('ungesichert', true); clearTimeout(uhr); uhr = setTimeout(jetztSichern, 700);
}
export async function jetztSichern(extra) { clearTimeout(uhr); if (!G.ungesichert) return; try { await sichere(extra); } catch { /* wird beim nächsten Öffnen nachgeholt */ } melde(); }
export async function teste() {
  G.test = 'unterwegs'; melde(); const um = Date.now(); await jetztSichern();
  try { const r = await ruf('test', 'POST', {}); if (r.d.status === 'weg') G.push = 'weg'; if (r.d.status !== 'ok') G.test = r.status === 429 ? null : 'fehler'; } catch { G.test = 'fehler'; }
  melde(); setTimeout(() => { if (G.test === 'unterwegs' && Date.now() - um > 14000) { G.test = 'still'; melde(); } }, 15000);
}
export async function gesehen(id) { G.gesehen[id] = true; melde(); try { const r = await ruf('gesehen', 'POST', { spiele: [id] }); if (r.ok) uebernimm(r.d); } catch { delete G.gesehen[id]; G.offline = true; } melde(); }

export function starte(oeffne) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', ({ data }) => { if (data?.art === 'ankunft') { G.letzte = Date.now(); if (data.test) G.test = 'da'; else lade(); melde(); } if (data?.art === 'oeffne') lade().then(() => data.spiel && oeffne(data.spiel)); });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) jetztSichern({ keepalive: true }); else lade(); });
  addEventListener('online', lade); setInterval(() => { if (!document.hidden) lade(); }, 5 * 6e4);
  return lade();
}
