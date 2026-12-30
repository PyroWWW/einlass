// Nachgebaute Außenwelt: Spielplan, Vereinsseite und Push-Dienst. Die Uhr lässt sich vorspulen.
import { DatabaseSync } from 'node:sqlite'; import { webcrypto as wc } from 'node:crypto';
import { Kern } from '../../src/kern.js'; import { berlin } from '../../public/gemeinsam/zeit.js'; import { b64, unb64 } from '../../src/push.js'; import { standard } from '../../public/gemeinsam/regeln.js';
import { seite } from './hilfe.js';
const V = 'https://www.hannover96.de', enc = new TextEncoder();
const TEAM = { H96: [55, 'Hannover 96'], WOB: [131, 'VfL Wolfsburg', 'Wolfsburg'], D98: [118, 'SV Darmstadt 98', 'Darmstadt'], KSC: [105, 'Karlsruher SC', 'Karlsruhe'], BOC: [129, 'VfL Bochum', 'Bochum'], DSC: [83, 'DSC Arminia Bielefeld', 'Bielefeld'], FCK: [76, '1. FC Kaiserslautern', 'Kaiserslautern'], A: [1, 'Team A', 'A'], B: [2, 'Team B', 'B'] };
export function spiel(id, tag, heim, gast, ms, liga = 'bl2') { const t = k => ({ teamId: TEAM[k][0], teamName: TEAM[k][1], shortName: TEAM[k][2] ?? TEAM[k][1], teamIconUrl: `https://upload.wikimedia.org/${TEAM[k][0]}.svg` }); return { matchID: id, leagueShortcut: liga, matchDateTimeUTC: new Date(ms).toISOString(), group: { groupName: `${tag}. Spieltag`, groupOrderID: tag }, team1: t(heim), team2: t(gast) }; }
export const zeitWOB = berlin(2027, 1, 31, 13, 30);
export function welt(start = berlin(2027, 1, 4, 12)) {
  const w = { uhr: start, abrufe: [], pushes: [], pushStatus: 201, stoerung: null, meldungen: [], plan: [], pokal: [], geraete: {} };
  // Je Spieltag ein zweites Spiel zu anderer Zeit, damit die Ansetzung als genau gilt
  const mit = (id, tag, h, g, ms, genau = true) => [spiel(id, tag, h, g, ms), spiel(id + 1000, tag, 'A', 'B', genau ? ms + 864e5 : ms)];
  w.plan = [...mit(1, 18, 'DSC', 'H96', berlin(2027, 1, 15, 18, 30)), ...mit(20, 20, 'WOB', 'H96', zeitWOB), ...mit(21, 21, 'H96', 'D98', berlin(2027, 2, 5, 18, 30)), ...mit(24, 24, 'BOC', 'H96', berlin(2027, 2, 28, 13, 30), false)];
  const html = t => new Response(t, { headers: { 'content-type': 'text/html' } }), json = o => new Response(JSON.stringify(o));
  w.fetch = async (u, o = {}) => {
    u = String(u?.url ?? u); w.abrufe.push({ u, um: w.uhr, kopf: o.headers }); const h = new URL(u).host;
    if (h === 'web.push.apple.com') { const s = typeof w.pushStatus === 'function' ? w.pushStatus(u) : w.pushStatus; if (s === 201) w.pushes.push({ um: w.uhr, geraet: u.split('/').pop(), ttl: o.headers.ttl, ...JSON.parse(await entschluessle(o.body, w.geraete[u])) }); return new Response(null, { status: s }); }
    if (w.stoerung) { const r = w.stoerung(u); if (r) return r; }
    if (h === 'api.openligadb.de') return json(/getmatchdata\/bl2\/2026$/.test(u) ? w.plan : /dfb\/2026$/.test(u) ? w.pokal : []);
    if (h === 'upload.wikimedia.org') return new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { 'content-type': 'image/svg+xml' } });
    const links = w.meldungen.map(m => `<a href="${m.pfad}" title="${m.teaser} ${m.titel}">${m.titel}</a>`).join('') + '<a href="/newscenter/news/details/x1-training.html" title="Training">Training</a>';
    if (u === V + '/startseite' || u === V + '/tickets/vorverkaufsstarts') return html(`<html><body>${links}</body></html>`);
    if (u === V + '/rss') return html(`<rss><channel>${[...w.meldungen, ...[1, 2, 3, 4, 5].map(i => ({ pfad: `/newscenter/news/details/n${i}-x.html`, teaser: 'Lüttjes', titel: 'vom Tage' }))].map(m => `<item><title>${m.teaser} ${m.titel}</title><link>${V}${m.pfad}</link></item>`).join('')}</channel></rss>`);
    const m = w.meldungen.find(x => V + x.pfad === u); return m ? html(m.html ?? seite(m)) : new Response('weg', { status: 404 });
  };
  const db = new DatabaseSync(':memory:'), sql = { exec(q, ...p) { if (!p.length && /;\s*\S/.test(q)) { db.exec(q); return { toArray: () => [] }; } const s = db.prepare(q); const r = /^\s*(select|with)|returning/i.test(q) ? s.all(...p) : (s.run(...p), []); return { toArray: () => r }; } };
  w.sql = sql; w.neu = () => { w.kern = new Kern({ sql, fetch: w.fetch, jetzt: () => w.uhr, pause: 0 }); }; w.neu();
  /** Spult vor und weckt den Kern genau dann, wenn er es verlangt */
  w.bis = async ziel => { for (let i = 0; ; i++) { if (i > 20000) throw new Error('Endlosschleife'); const n = Math.max(w.uhr, w.kern.naechster()); if (n > ziel) break; w.uhr = Math.max(n, w.uhr + 1); await w.kern.tick(); } w.uhr = ziel; };
  w.api = (pfad, { token = 'a'.repeat(43), method = 'GET', body } = {}) => w.kern.anfrage(new Request('https://einlass.test.workers.dev' + pfad, { method, headers: token ? { authorization: 'Bearer ' + token } : {}, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }));
  w.anmelden = async (name, aendern = () => {}) => {
    const k = await wc.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await wc.subtle.exportKey('raw', k.publicKey)), auth = wc.getRandomValues(new Uint8Array(16)), endpoint = 'https://web.push.apple.com/' + name;
    w.geraete[endpoint] = { priv: k.privateKey, pub, auth }; const einst = standard(); aendern(einst); const g = { token: name.padEnd(43, '_'), einst, abo: { endpoint, keys: { p256dh: b64(pub), auth: b64(auth) } } };
    g.speichern = async () => { const r = await w.api('/api/geraet', { method: 'PUT', token: g.token, body: { einst: g.einst, abo: g.abo } }); if (!r.ok) throw new Error('Anmeldung ' + r.status + await r.text()); return r.json(); };
    g.meine = () => w.pushes.filter(p => p.geraet === name); await g.speichern(); return g;
  };
  return w;
}
export const WOB = (o = {}) => ({ pfad: '/newscenter/news/details/new9f00aa-ticketverkauf-fuer-wolfsburg-startet-am-mittwoch.html', stand: '08.01.2027', teaser: 'Auswärtsspiel Ende Januar:', titel: 'Ticketverkauf für Wolfsburg startet am Mittwoch', kurz: 'Der Ticketverkauf für unser Auswärtsspiel beim VfL Wolfsburg beginnt am Mittwoch, den 13. Januar.', text: ['Am Sonntag, den 31. Januar, um 13.30 Uhr sind wir beim VfL Wolfsburg zu Gast. Mitglieder sowie Dauerkarteninhaberinnen und -inhaber können sich ab Mittwoch, den 13. Januar, 10 Uhr, Tickets sichern. Der freie Verkauf startet am Freitag, den 15. Januar, 10 Uhr.'], ...o });
async function entschluessle(b, { priv, pub, auth }) {
  const hk = async (salt, ikm, info, n) => new Uint8Array(await wc.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await wc.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const salz = b.slice(0, 16), as = b.slice(21, 86), geheim = new Uint8Array(await wc.subtle.deriveBits({ name: 'ECDH', public: await wc.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, priv, 256));
  const ikm = await hk(auth, geheim, new Uint8Array([...enc.encode('WebPush: info\0'), ...pub, ...as]), 32), k = await wc.subtle.importKey('raw', await hk(salz, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const r = new Uint8Array(await wc.subtle.decrypt({ name: 'AES-GCM', iv: await hk(salz, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, k, b.slice(86))); return new TextDecoder().decode(r.slice(0, r.lastIndexOf(2)));
}
void unb64;
