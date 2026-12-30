// Mitteilungsregeln. Läuft unverändert im Browser (Vorschau) und auf dem Server (Versand),
// damit die Vorschau immer genau das zeigt, was wirklich verschickt wird.
import { berlin, teile, tageZurueck, dauer, zahl, MINUTE } from './zeit.js';

export const PRESETS = {
  entspannt: { neu: true, anders: true, schaetz: false, term: false, erin: [1440], start: true, frei: false, dran: false, abstand: 5, anzahl: 6 },
  normal: { neu: true, anders: true, schaetz: false, term: true, erin: [1440, 60], start: true, frei: false, dran: false, abstand: 5, anzahl: 6 },
  alles: { neu: true, anders: true, schaetz: true, term: true, erin: [4320, 1440, 60, 10], start: true, frei: true, dran: true, abstand: 5, anzahl: 6 },
};
const SCHLUESSEL = Object.keys(PRESETS.normal);
export const standard = () => ({ v: 1, preset: 'normal', eigene: structuredClone(PRESETS.normal), aus: {}, heim: {}, spiele: {}, verkauf: 'mit', ruhe: { an: true, von: '22:00', bis: '07:00', ausnahme: true }, heimZeigen: true });

/* ---------- Drei Ebenen: Allgemein > Heim/Auswärts > Spiel ---------- */
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const basis = S => S.preset === 'eigene' ? S.eigene : PRESETS[S.preset];
const eltern = (S, ebene, spiel) => ebene === 'spiel' ? wirksam(S, spiel.ort) : basis(S);
const eigenes = (S, ebene, spiel) => ebene === 'alle' ? {} : ebene === 'spiel' ? S.spiele[spiel.id]?.o ?? {} : S[ebene];
export const modus = (S, spiel) => S.spiele[spiel.id]?.modus ?? 'standard';
export function wirksam(S, ebene, spiel) {
  if (ebene === 'alle') return basis(S);
  if (ebene === 'spiel' && modus(S, spiel) !== 'eigene') return eltern(S, ebene, spiel);
  return { ...eltern(S, ebene, spiel), ...eigenes(S, ebene, spiel) };
}
export const abweichungen = (S, ebene, spiel) => Object.keys(eigenes(S, ebene, spiel));
export function setze(S, ebene, spiel, k, wert) {
  if (ebene === 'alle') { S.eigene = { ...structuredClone(basis(S)), [k]: wert }; S.preset = 'eigene'; return; }
  if (ebene === 'spiel') S.spiele[spiel.id] ??= { modus: 'eigene', o: {} };
  const o = eigenes(S, ebene, spiel);
  if (gleich(eltern(S, ebene, spiel)[k], wert)) delete o[k]; else o[k] = wert;
}
export const zuruecksetzen = (S, ebene, spiel, k) => { delete eigenes(S, ebene, spiel)[k]; };

/* ---------- Zustand eines Spiels aus Sicht dieses Geräts ---------- */
/** Für die Liga gilt die Dauerkarte, deshalb lassen sich Heimspiele ausblenden. Im Pokal gilt sie nicht. */
export const sichtbar = (S, g) => S.heimZeigen || g.ort !== 'heim' || !!g.pokal;
export function phaseVon(S, t) {
  for (const k of { mit: ['mit', 'dk', 'frei'], dk: ['dk', 'frei'], frei: ['frei'] }[S.verkauf]) if (t?.[k] != null) return k;
  return null;
}
export const verkaufsstart = (S, g) => { const t = g.termin, k = phaseVon(S, t); return k ? t[k] : null; };
export function zustand(S, g, jetzt) {
  const t = g.termin;
  if (t?.vergriffen) return 'vergriffen';
  if (t?.unklar) return 'unklar';
  const s = verkaufsstart(S, g);
  if (s != null) return jetzt >= s ? 'laeuft' : 'bestaetigt';
  if (t?.keinFrei) return 'keinfrei';
  if (t && (t.mit != null || t.dk != null)) return 'offen';
  return g.schaetzung ? 'geschaetzt' : 'offen';
}

/* ---------- Ruhezeit ---------- */
const min = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
/** Verschiebt in der Ruhezeit ans Ende. Wäre das zu spät für die Grenze, kommt die Meldung kurz vor der Ruhezeit. */
export function ruhig(S, t, grenze = Infinity) {
  const r = S.ruhe; if (!r.an || r.von === r.bis) return t;
  const x = teile(t), jetzt = x.h * 60 + x.mi, v = min(r.von), b = min(r.bis), nacht = v > b;
  if (!(nacht ? jetzt >= v || jetzt < b : jetzt >= v && jetzt < b)) return t;
  const ende = berlin(x.j, x.m, x.t + (nacht && jetzt >= v ? 1 : 0), 0, b);
  if (ende < grenze) return ende;
  return berlin(x.j, x.m, x.t - (nacht && jetzt < b ? 1 : 0), 0, v) - MINUTE;
}

/* ---------- Plan: alle Verkaufs-Mitteilungen für ein Spiel ---------- */
/** Liefert die Mitteilungen ab `ab`, sortiert. schluessel ist je Termin eindeutig und verhindert doppelte Meldungen. */
export function plan(S, g, ab = 0) {
  if (!sichtbar(S, g) || modus(S, g) === 'aus') return [];
  const t = g.termin, start = verkaufsstart(S, g);
  if (!t || t.unklar || t.vergriffen || start == null) return [];
  const e = wirksam(S, 'spiel', g), L = [], k = (art, x) => `${g.id}|${start}|${art}|${x}`;
  const dazu = (art, zeit, schluessel, text) => { if (!L.some(y => Math.floor(y.zeit / MINUTE) === Math.floor(zeit / MINUTE))) L.push({ art, zeit, schluessel, text, start }); };
  const s = S.ruhe.ausnahme ? start : ruhig(S, start);
  if (e.start) dazu('start', s, k('start', 0), 'Verkauf läuft');
  for (const m of [...e.erin].sort((a, b) => a - b)) dazu('erin', ruhig(S, m % 1440 === 0 ? tageZurueck(start, m / 1440) : start - m * MINUTE, start), k('erin', m), `${dauer(m)} vorher`);
  if (e.start && e.dran) for (let i = 1; i < e.anzahl; i++) dazu('dran', s + i * e.abstand * MINUTE, k('dran', i), 'Dranbleiben');
  if (e.frei && t.frei != null && t.frei > start) dazu('frei', S.ruhe.ausnahme ? t.frei : ruhig(S, t.frei), `${g.id}|${t.frei}|frei|0`, 'Freier Verkauf startet');
  return L.filter(x => x.zeit >= ab && x.zeit < g.anstoss).sort((a, b) => a.zeit - b.zeit);
}

/* ---------- Vorschau in Klartext ---------- */
const teileText = (S, e) => [...[...e.erin].sort((a, b) => b - a).map(m => `${dauer(m)} vorher`), e.start && 'zum Verkaufsstart', e.frei && S.verkauf !== 'frei' && 'zum freien Verkauf'].filter(Boolean);
const dranText = e => e.start && e.dran && e.anzahl > 1 ? ` Zum Start meldet sich die App alle ${zahl(e.abstand, 'Minute', 'Minuten')}, höchstens ${e.anzahl} Mal, bis du bestätigst.` : '';
export function vorschau(S, g, jetzt) {
  if (!sichtbar(S, g)) return { satz: 'Heimspiele sind ausgeblendet. Du bekommst für dieses Spiel keine Mitteilungen.', liste: [] };
  if (modus(S, g) === 'aus') return { satz: 'Du bekommst für dieses Spiel keine Mitteilungen.', liste: [] };
  const e = wirksam(S, 'spiel', g), z = zustand(S, g, jetzt), L = plan(S, g, jetzt), haupt = L.filter(x => x.art !== 'dran');
  const auch = [e.anders && 'der Termin sich ändert', e.schaetz && z === 'geschaetzt' && 'die Schätzung sich ändert', e.term && 'das Spiel genau terminiert oder verlegt wird'].filter(Boolean);
  const zusatz = auch.length ? `Außerdem, falls ${auch.join(' oder ')}.` : '';
  if (z === 'vergriffen') return { satz: 'Alle Karten sind vergriffen. Es kommen keine Erinnerungen mehr.', liste: [], zusatz };
  if (z === 'keinfrei') return { satz: 'Für dieses Spiel ist kein freier Verkauf geplant.', liste: [], zusatz };
  if (['geschaetzt', 'unklar', 'offen'].includes(z)) {
    const w = teileText(S, e);
    return { satz: `${e.neu ? 'Du bekommst Bescheid, sobald der Termin bestätigt ist.' : 'Der Termin ist noch nicht bestätigt.'}${w.length ? ` Danach ${zahl(w.length, 'Mitteilung', 'Mitteilungen')}: ${w.join(', ')}.` : ''}${dranText(e)}`, liste: [], zusatz };
  }
  if (!haupt.length) return { satz: z === 'laeuft' ? 'Der Verkauf läuft schon. Es kommen keine Erinnerungen mehr.' : 'Du bekommst für dieses Spiel keine Erinnerungen.', liste: [], zusatz };
  return { satz: `Du bekommst für dieses Spiel ${zahl(haupt.length, 'Mitteilung', 'Mitteilungen')}:`, liste: haupt.map(({ text, zeit }) => ({ text, zeit })), zusatz: [dranText(e).trim(), zusatz].filter(Boolean).join(' ') };
}
export function vorschauEbene(S, ebene) {
  const e = wirksam(S, ebene), w = teileText(S, e), wer = { alle: 'pro Spiel', aus: 'pro Auswärtsspiel', heim: 'pro Heimspiel' }[ebene];
  return w.length ? `Du bekommst ${wer} ${zahl(w.length, 'Mitteilung', 'Mitteilungen')} zum Verkauf: ${w.join(', ')}.${dranText(e)}` : `Du bekommst ${wer} keine Erinnerungen zum Verkauf.`;
}

/* ---------- Eingaben vom Gerät prüfen ---------- */
const ganz = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const istZeit = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
function pruefeWerte(o) {
  const r = {}; if (!o || typeof o !== 'object') return r;
  for (const k of SCHLUESSEL) {
    if (!Object.hasOwn(o, k)) continue; const v = o[k];
    if (k === 'erin') { if (Array.isArray(v)) r.erin = [...new Set(v.filter(x => ganz(x, 1, 60480)))].sort((a, b) => b - a).slice(0, 20); }
    else if (k === 'abstand') { if (ganz(v, 1, 120)) r[k] = v; }
    else if (k === 'anzahl') { if (ganz(v, 1, 30)) r[k] = v; }
    else if (typeof v === 'boolean') r[k] = v;
  }
  return r;
}
export function pruefe(x) {
  const S = standard(); if (!x || typeof x !== 'object') return S;
  if (Object.hasOwn(PRESETS, x.preset) || x.preset === 'eigene') S.preset = x.preset;
  S.eigene = { ...S.eigene, ...pruefeWerte(x.eigene) }; S.aus = pruefeWerte(x.aus); S.heim = pruefeWerte(x.heim);
  if (['mit', 'dk', 'frei'].includes(x.verkauf)) S.verkauf = x.verkauf;
  if (typeof x.heimZeigen === 'boolean') S.heimZeigen = x.heimZeigen;
  for (const k of ['von', 'bis']) if (istZeit(x.ruhe?.[k])) S.ruhe[k] = x.ruhe[k];
  for (const k of ['an', 'ausnahme']) if (typeof x.ruhe?.[k] === 'boolean') S.ruhe[k] = x.ruhe[k];
  for (const [id, v] of Object.entries(x.spiele ?? {}).slice(0, 80)) if (/^\d{1,12}$/.test(id) && ['standard', 'eigene', 'aus'].includes(v?.modus)) S.spiele[id] = { modus: v.modus, o: pruefeWerte(v.o) };
  return S;
}
