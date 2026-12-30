// Liest Meldungen von hannover96.de. Grundsatz: Was nicht eindeutig ist, wird als unklar gemeldet, nie geraten.
import { berlin, teile, tagNummer, MONATE, TAG } from '../public/gemeinsam/zeit.js';

export const VEREIN = 'https://www.hannover96.de';
const WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', ndash: '-', mdash: '-', bdquo: '"', ldquo: '"', rdquo: '"' };
const entschluesseln = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (a, k) => k[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, Number(k[1] === 'x' ? '0' + k.slice(1) : k.slice(1)) || 32)) : ENT[k] ?? a);
const absaetze = html => entschluesseln(html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|\/p|\/div|\/h\d|\/li|\/td|\/tr)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))
  .split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
const textVon = html => absaetze(html).join(' ');

/* ---------- Welche Meldungen sind interessant? ---------- */
export const istTicketMeldung = s => /ticket|karten|verkauf/i.test(s) && !/trading|sammelkarten|autogrammkarten|dauerkarte|fanshop|gewinn|verlos|trikot/i.test(s);
const PFAD = /^https:\/\/www\.hannover96\.de\/newscenter\/news\/details\/[\w%.-]+$/;
export function leseRss(xml) {
  if (!/<rss[\s>]/i.test(xml)) throw new Error('Feed nicht erkannt');
  const r = [];
  for (const [, i] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const f = k => entschluesseln((i.match(new RegExp(`<${k}[^>]*>([\\s\\S]*?)</${k}>`))?.[1] ?? '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).replace(/\s+/g, ' ').trim();
    if (PFAD.test(f('link')) && f('title')) r.push({ url: f('link'), titel: f('title') });
  }
  if (r.length < 5) throw new Error('Feed enthält kaum Meldungen, Aufbau vermutlich geändert');
  return r;
}
/** Links auf Meldungen von Startseite und Vorverkaufsseite. Als Titel dient notfalls die Adresse. */
export function leseLinks(html) {
  const m = new Map();
  for (const [, href, rest] of html.matchAll(/<a\b[^>]*?href="([^"]+)"([^>]*)>/g)) {
    const url = (href.startsWith('/') ? VEREIN + href : href).split(/[?#]/)[0];
    if (!PFAD.test(url)) continue;
    const titel = entschluesseln(rest.match(/title="([^"]*)"/)?.[1] ?? '') || url.split('/').pop().replace(/\.html$/, '').replace(/-/g, ' ');
    if (!m.has(url)) m.set(url, { url, titel });
  }
  return [...m.values()];
}

/* ---------- Gegner erkennen ---------- */
const EXTRA = { braunschweig: ['Derby', 'BTSV'], berlin: ['Union'], köln: ['Cologne'], gladbach: ['Borussia'] };
export function rufnamen(gegner) {
  const w = gegner.replace(/\bSt\. /g, 'St._').split(/[\s/]+/).map(x => x.replace('_', ' ')).filter(x => /[a-zäöüß]{4,}/i.test(x) && !/^(SpVgg|Greuther|Arminia|Eintracht|Energie|Dynamo|Holstein|Borussia|Fortuna|Preußen|Verein|Karlsruher|Hamburger|Rot-Weiss|Schalke 04)$/i.test(x));
  if (/Karlsruher/.test(gegner)) w.push('Karlsruhe'); if (/Hamburger/.test(gegner)) w.push('Hamburg', 'HSV');
  for (const x of [...w]) w.push(...(EXTRA[x.toLowerCase()] ?? []));
  return w.length ? w : [gegner];
}
const flucht = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nennt = (text, gegner) => rufnamen(gegner).some(n => new RegExp(`(^|[^A-Za-zÄÖÜäöüß])${flucht(n)}`, 'i').test(text) || (n === 'Derby' && /derby/i.test(text)));

/* ---------- Datumsangaben ---------- */
const DATUM = new RegExp(`(?:(${WT.join('|')})(?:morgen|mittag|abend)?,?\\s+(?:den\\s+|dem\\s+)?)?(\\d{1,2})\\.\\s*(${MONATE.join('|')})(?:\\s+(\\d{4}))?(?:[\\s,(]*(?:(?:ebenfalls|um|ab|Anstoß|Anpfiff:?)\\s+)*(\\d{1,2})(?:[.:](\\d{2}))?\\s*Uhr)?`, 'g');
/** Jahr aus dem Stand der Meldung ableiten: das nächstliegende, höchstens 200 Tage entfernt */
function jahr(t, m, stand) {
  const j = teile(stand).j, r = [j - 1, j, j + 1].map(x => [x, Math.abs(berlin(x, m, t) - stand)]).sort((a, b) => a[1] - b[1])[0];
  return r[1] <= 200 * TAG ? r[0] : null;
}
function daten(satz, stand) {
  const r = []; let ende = 0;
  for (const a of satz.matchAll(DATUM)) {
    const t = Number(a[2]), m = MONATE.indexOf(a[3]) + 1, j = a[4] ? Number(a[4]) : jahr(t, m, stand), zeit = a[5] != null;
    r.push({ vor: satz.slice(ende, a.index), ende: a.index + a[0].length, zeit, ms: j && berlin(j, m, t, zeit ? Number(a[5]) : 10, Number(a[6] ?? 0)), falsch: !!a[1] && !!j && WT[teile(berlin(j, m, t, 12)).wt] !== a[1] });
    ende = a.index + a[0].length;
  }
  r.forEach((x, i) => { x.nach = satz.slice(x.ende, r[i + 1] ? satz.indexOf(r[i + 1].vor, x.ende) + r[i + 1].vor.length : undefined); });
  return r;
}
const phase = s => /freie[rnms]?\s+(ticket-?|karten)?verkauf/i.test(s) ? 'frei' : /(weitere|nächste|zweite|dritte)\s+(verkaufs|vorverkaufs)?phase/i.test(s) ? 'dk' : /mitglied|vorkaufsrecht|(ticket|karten|vor)-?(vor)?verkauf|verkauf\s+(startet|beginnt)/i.test(s) ? 'mit' : null;

/**
 * Liest eine Meldung. Liefert je erkanntem Spiel die Verkaufsphasen:
 * { mit, dk, frei } in ms oder null, dazu ohneZeit[], keinFrei, vergriffen, unklar (Grund).
 */
export function leseArtikel(html, spiele) {
  const ab = html.indexOf('news-detail-content__teaser');
  const titelHtml = html.match(/<h1[^>]*news-detail-content__title[^>]*>([\s\S]*?)<\/h1>/)?.[1];
  const st = html.match(/<time datetime="(\d{2})\.(\d{2})\.(\d{4})"/);
  if (ab < 0 || !titelHtml || !st) throw new Error('Aufbau der Meldung nicht erkannt');
  const stand = berlin(+st[3], +st[2], +st[1]), titel = textVon(titelHtml);
  const teaser = textVon('<p ' + html.slice(ab, html.indexOf('</h2>', ab))).replace(/^[^>]*>\s*/, '').trim();
  let teil = html.slice(html.lastIndexOf('</h1>', html.indexOf('news-detail-content__bodytext')) + 5);
  const schluss = teil.indexOf('class="recent-news"'); if (schluss > 0) teil = teil.slice(0, teil.lastIndexOf('<', schluss));
  const abs = absaetze(teil), kopf = `${teaser} ${titel} ${abs[0] ?? ''}`, alles = [teaser, titel, ...abs].join('\n');

  const spieltage = new Set(daten(alles, stand).filter(d => d.ms).map(d => tagNummer(d.ms)));
  const imKopf = spiele.filter(s => s.anstoss > stand - TAG && s.anstoss < stand + 200 * TAG && nennt(kopf, s.gegner));
  let treffer = imKopf.filter(s => spieltage.has(tagNummer(s.anstoss)));
  // Spieldatum fehlt im Text: nur dann zuordnen, wenn es genau ein Spiel gegen diesen Gegner sein kann
  if (!treffer.length && imKopf.length === 1) treffer = imKopf;
  const erg = { titel: `${teaser} ${titel}`.trim(), stand, spiele: {} };
  if (!treffer.length) { if (imKopf.length) erg.zweifel = imKopf.map(s => s.id); return erg; }

  const andere = spiele.filter(s => !treffer.some(t => t.gegner === s.gegner)), funde = { mit: [], dk: [], frei: [] };
  let falsch = false, unplausibel = false, dkGleich = false, keinFrei = false;
  for (const a of abs) {
    if (andere.some(s => nennt(a, s.gegner)) && !treffer.some(s => nennt(a, s.gegner))) continue; // handelt von anderen Spielen
    if (/kein(en)?\s+freie[rn]\s+verkauf/i.test(a)) keinFrei = true;
    for (const satz of a.split(/(?<!\d)[.!?]\s+(?=[A-ZÄÖÜ0-9"„])/)) {
      const ds = daten(satz, stand);
      for (const d of ds) {
        if (d.ms && treffer.some(s => tagNummer(s.anstoss) === tagNummer(d.ms))) { if (d.falsch) falsch = true; continue; }
        if (d.ms && andere.some(s => tagNummer(s.anstoss) === tagNummer(d.ms) && nennt(satz, s.gegner))) continue;
        const p = ds.length === 1 ? phase(satz) : phase(d.vor) ?? phase(d.nach);
        if (!p) continue;
        if (d.falsch) { falsch = true; continue; }
        if (!d.ms || treffer.some(s => d.ms >= s.anstoss || d.ms < s.anstoss - 120 * TAG)) { unplausibel = true; continue; }
        funde[p].push(d);
        if (p === 'mit' && /dauerkarte/i.test(satz)) dkGleich = true;
      }
    }
  }
  const ohneZeit = []; let widerspruch = false;
  const eine = k => {
    const f = funde[k]; if (!f.length) return null;
    const mitZeit = f.filter(d => d.zeit), wahl = mitZeit[0] ?? f[0];
    if (f.some(d => tagNummer(d.ms) !== tagNummer(wahl.ms)) || mitZeit.some(d => d.ms !== wahl.ms)) widerspruch = true;
    if (!mitZeit.length) ohneZeit.push(k);
    return wahl.ms;
  };
  const e = { mit: eine('mit'), dk: eine('dk'), frei: eine('frei') };
  if (e.dk == null && dkGleich) { e.dk = e.mit; if (ohneZeit.includes('mit')) ohneZeit.splice(1, 0, 'dk'); }
  if (e.mit && e.frei && e.frei < e.mit) widerspruch = true;
  if (ohneZeit.length) e.ohneZeit = ohneZeit;
  if (keinFrei) e.keinFrei = true;
  if (/vergriffen|ausverkauft/i.test(`${teaser} ${titel}`)) e.vergriffen = true;
  const halt = kopf.match(/verkauf[^.]{0,80}?(verschoben|verlegt|abgesagt|gestoppt|ausgesetzt)/i)?.[1]?.toLowerCase();
  const unklar = halt ? (/verschoben|verlegt/.test(halt) ? 'verschoben' : 'abgesagt') : falsch ? 'wochentag' : widerspruch ? 'widerspruch' : unplausibel ? 'unplausibel' : e.mit == null && e.dk == null && e.frei == null && !e.vergriffen ? 'kein-termin' : null;
  if (unklar) { Object.assign(e, { mit: null, dk: null, frei: null, unklar }); delete e.ohneZeit; }
  for (const s of treffer) erg.spiele[s.id] = { ...e, stand };
  return erg;
}

/** Führt den bekannten Termin mit einer frisch gelesenen Meldung zusammen. art: 'neu' | 'anders' | 'unklar' | null */
export function uebernehmen(alt, neu) {
  const hat = t => !!t && (t.mit != null || t.dk != null || t.frei != null);
  if (!alt) return neu.unklar ? { termin: neu, art: 'unklar' } : { termin: neu, art: hat(neu) ? 'neu' : null };
  const gilt = neu.quelle === alt.quelle || neu.stand >= alt.stand;
  if (!gilt) return { termin: neu.vergriffen ? { ...alt, vergriffen: true } : alt, art: null };
  if (neu.unklar) {
    if (alt.unklar) return { termin: { ...alt, stand: neu.stand, quelle: neu.quelle }, art: null };
    if (neu.unklar === 'kein-termin' && hat(alt)) return { termin: alt, art: null };
    return { termin: { ...neu, bekannt: hat(alt) }, art: hat(alt) ? 'anders' : 'unklar' };
  }
  const t = { ...alt, ...neu }, offen = []; let geaendert = false;
  for (const k of ['mit', 'dk', 'frei']) {
    const grob = neu.ohneZeit?.includes(k), altGrob = alt.ohneZeit?.includes(k);
    if (neu[k] == null) { t[k] = alt[k] ?? null; if (altGrob) offen.push(k); continue; }
    if (alt[k] != null && grob && !altGrob && tagNummer(alt[k]) === tagNummer(neu[k])) { t[k] = alt[k]; continue; }
    if (grob) offen.push(k);
    if (alt[k] != null && alt[k] !== neu[k]) geaendert = true;
  }
  delete t.ohneZeit; if (offen.length) t.ohneZeit = offen;
  if (alt.vergriffen && neu.vergriffen !== true && neu.quelle !== alt.quelle) t.vergriffen = true;
  delete t.unklar; delete t.bekannt; if (t.frei != null) delete t.keinFrei;
  const art = geaendert || (alt.unklar && alt.bekannt && hat(t)) ? 'anders' : !hat(alt) && hat(t) ? 'neu' : null;
  return { termin: t, art };
}
