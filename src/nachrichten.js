// Was ein Gerät jetzt bekommen soll, und in welchen Worten.
import { plan, ruhig, verkaufsstart, phaseVon, sichtbar, modus, wirksam } from '../public/gemeinsam/regeln.js';
import { datum, uhr, dauer, relativ, tagNummer, zahl, MINUTE } from '../public/gemeinsam/zeit.js';

const STUNDE = 60 * MINUTE;
/** So lange darf eine Meldung nach einem Ausfall noch nachgereicht werden */
const GNADE = { start: STUNDE, frei: STUNDE, erin: 30 * MINUTE, dran: 10 * MINUTE };
export const EREIGNIS_FRIST = 30 * STUNDE;
const RANG = ['start', 'termin', 'frei', 'erin', 'dran', 'spiel', 'schaetz'];
export const okSchluessel = (spiel, start) => `ok|${spiel}|${start}`;
const zp = t => `${datum(t)}, ${uhr(t)}`;
const liste = a => a.length > 3 ? zahl(a.length, 'Spiel', 'Spiele') : a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a.at(-1)}` : a[0];
const verkauf = (S, t) => phaseVon(S, t) === 'frei' ? 'Freier Verkauf' : 'Vorverkauf';
const spielText = g => `${g.ort === 'aus' ? 'Auswärtsspiel' : 'Heimspiel'} am ${datum(g.anstoss)}`;

/** Bewertet ungesendete Ereignisse eines Spiels aus Sicht des Geräts. null = geht dieses Gerät nichts an */
function neuigkeit(S, g, evs) {
  if (!sichtbar(S, g) || modus(S, g) === 'aus') return null;
  const e = wirksam(S, 'spiel', g), art = evs[0].art, alt = evs[0].alt;
  if (art === 'schaetz') return e.schaetz && !g.termin && g.schaetzung && tagNummer(alt) !== tagNummer(g.schaetzung.mit) ? { art, titel: 'Neue Schätzung', text: `Verkauf voraussichtlich etwa ${datum(g.schaetzung.mit)}`, einzeln: `etwa ${datum(g.schaetzung.mit)}`, gleich: 'schaetz' } : null;
  if (art === 'spiel') {
    if (!e.term || !g.genau || (alt.genau && alt.anstoss === g.anstoss)) return null;
    return { art, titel: alt.genau ? 'Spiel verlegt' : 'Genau terminiert', text: `${g.ort === 'aus' ? 'Auswärts' : 'Zuhause'} am ${zp(g.anstoss)}`, einzeln: zp(g.anstoss), gleich: 'spiel' + !!alt.genau };
  }
  const t = g.termin; if (!t) return null;
  const v = verkaufsstart(S, { termin: alt }), n = verkaufsstart(S, g), m = (pref, titel, text) => e[pref] ? { art, titel, text, gleich: titel + n } : null;
  if (t.unklar) {
    if (alt?.unklar) return null;
    if (t.unklar === 'verschoben' || t.unklar === 'abgesagt') return m('anders', `Verkauf ${t.unklar}`, 'Einen neuen Termin nennt der Verein noch nicht. Sobald er feststeht, bekommst du Bescheid.');
    return m(v != null ? 'anders' : 'neu', 'Termin unklar', 'Die Meldung des Vereins ist nicht eindeutig. Bitte sieh in der Quelle nach.');
  }
  if (t.vergriffen) return !alt?.vergriffen && (n == null || n > evs.at(-1).um) ? m('anders', 'Vergriffen', `Für das ${spielText(g)} gibt es keine Karten mehr.`) : null;
  const zeit = n != null && `${zp(n)}${t.ohneZeit?.includes(phaseVon(S, t)) ? ' (Uhrzeit nicht genannt, meist 10:00 Uhr)' : ''}`;
  if (n != null && v == null) return m('neu', 'Termin bestätigt', `${verkauf(S, t)} ab ${zeit}. ${spielText(g)}.`);
  if (n != null && n !== v) return m('anders', 'Termin geändert', `${verkauf(S, t)} ab ${zeit}, statt ${zp(v)}.`);
  if (n == null && v != null) return m('anders', 'Termin unklar', 'Der Verein nennt den Termin nicht mehr. Bitte sieh in der Quelle nach.');
  if (n == null && t.keinFrei && !alt?.keinFrei) return m('neu', 'Kein freier Verkauf', `Für das ${spielText(g)} verkauft der Verein nur an Mitglieder und mit Dauerkarte.`);
  return null;
}
const stelle = (g, S, ev) => ruhig(S, ev.um, verkaufsstart(S, g) ?? Infinity);

/** Fällige und demnächst fällige Einträge für ein Gerät. d: { S, seit, gesendet:Set } */
export function lage(d, spiele, ereignisse, jetzt) {
  const { S, gesendet } = d, faellig = [], stumm = []; let naechste = Infinity;
  for (const g of spiele) {
    for (const x of plan(S, g, jetzt - STUNDE)) {
      if (gesendet.has(x.schluessel) || (x.art !== 'erin' && x.art !== 'frei' && gesendet.has(okSchluessel(g.id, x.start)))) continue;
      if (x.zeit > jetzt) { naechste = Math.min(naechste, x.zeit); continue; }
      if (x.zeit <= jetzt - GNADE[x.art] || (x.art === 'erin' && x.start <= jetzt)) continue;
      faellig.push({ g, art: x.art, x, schluessel: [x.schluessel] });
    }
    for (const art of ['termin', 'spiel', 'schaetz']) {
      const evs = ereignisse.filter(e => e.spiel === g.id && e.art === art && e.um > d.seit && e.um > jetzt - EREIGNIS_FRIST && !gesendet.has('ev|' + e.id)); if (!evs.length) continue;
      const n = neuigkeit(S, g, evs), schluessel = evs.map(e => 'ev|' + e.id); if (!n) { stumm.push(...schluessel); continue; }
      const zeit = Math.min(...evs.map(e => stelle(g, S, e))); if (zeit > jetzt) naechste = Math.min(naechste, zeit); else faellig.push({ g, art, n, schluessel });
    }
  }
  return { faellig, stumm, naechste };
}

/** Macht aus fälligen Einträgen möglichst wenige Mitteilungen: je Spiel nur die wichtigste, gleiche zusammengefasst. */
export function nachrichten(S, faellig, jetzt) {
  const jeSpiel = new Map();
  for (const f of faellig) { const a = jeSpiel.get(f.g.id) ?? []; a.push(f); jeSpiel.set(f.g.id, a); }
  const gruppen = new Map();
  for (const a of jeSpiel.values()) {
    a.sort((p, q) => RANG.indexOf(p.art) - RANG.indexOf(q.art) || (q.x?.zeit ?? 0) - (p.x?.zeit ?? 0));
    const f = a[0], k = f.n ? f.n.gleich : `${f.art}|${f.x.start}`, z = gruppen.get(k) ?? { f, spiele: [], schluessel: [] };
    z.spiele.push(f.g); z.n = [...(z.n ?? []), f.n]; z.schluessel.push(...a.flatMap(x => x.schluessel)); gruppen.set(k, z);
  }
  return [...gruppen.values()].map(({ f, spiele, schluessel, n }) => {
    const wer = liste(spiele.map(g => g.kurz)), g = spiele[0], x = f.x, mehr = spiele.length > 1, start = x?.start ?? null, dran = wirksam(S, 'spiel', g).dran;
    let titel, text;
    if (f.n) { titel = `${f.n.titel}: ${wer}`; text = mehr ? (f.n.einzeln ? spiele.map((s, i) => `${s.kurz} ${n[i].einzeln}`).join('. ') : f.n.text.replace(/\. (Auswärts|Heim)spiel am .*$/, '.')) : f.n.text; }
    else if (f.art === 'erin') {
      const min = Math.max(1, Math.round((start - jetzt) / MINUTE)), wann = min <= 90 ? `In ${dauer(min)}` : min < 720 ? `In ${zahl(Math.round(min / 60), 'Stunde', 'Stunden')}` : relativ(start, jetzt).replace(/^./, c => c.toUpperCase());
      titel = `${wann} Verkaufsstart: ${wer}`; text = `${verkauf(S, g.termin)} ab ${zp(start)}`;
    } else if (f.art === 'frei') { titel = `Freier Verkauf läuft: ${wer}`; text = `Seit ${zp(g.termin.frei)}`; }
    else if (f.art === 'dran') { titel = `Verkauf läuft noch: ${wer}`; text = 'Tippe hier, dann hören die Erinnerungen auf.'; }
    else { titel = `Verkauf läuft: ${wer}`; text = `${verkauf(S, g.termin)} seit ${uhr(start)}${mehr ? '' : `, ${spielText(g)}`}.${dran ? ' Tippe hier, sonst erinnert dich Einlass weiter.' : ''}`; }
    const ttl = f.art === 'erin' ? Math.max(60, Math.round((start - jetzt) / 1000)) : f.art === 'dran' ? 600 : f.x ? 3600 : 86400;
    return { schluessel, ttl, inhalt: { art: f.art, titel, text, tag: schluessel[0], spiel: g.id, spiele: spiele.map(s => s.id), start } };
  });
}
