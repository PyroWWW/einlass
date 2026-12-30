// Alle Zeiten sind Millisekunden (UTC). Gerechnet und angezeigt wird immer in Europe/Berlin.
const F = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const TAGE_LANG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MON = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const TAG = 864e5, MINUTE = 6e4;

// Abstand zu UTC je Stunde merken: Die Zeitzonen-Tabelle ist genau, aber langsam zu befragen
const versatz = new Map();
function abstand(ms) {
  const k = Math.floor(ms / 36e5); let v = versatz.get(k);
  if (v === undefined) {
    const o = {}; for (const p of F.formatToParts(k * 36e5)) if (p.type !== 'literal') o[p.type] = Number(p.value);
    v = Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) - k * 36e5;
    if (versatz.size > 5000) versatz.clear(); versatz.set(k, v);
  }
  return v;
}
/** Zerlegt einen Zeitpunkt in Berliner Ortszeit. wt: 0 = Sonntag */
export function teile(ms) {
  const d = new Date(ms + abstand(ms));
  return { j: d.getUTCFullYear(), m: d.getUTCMonth() + 1, t: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), wt: d.getUTCDay() };
}
/** Berliner Ortszeit in Millisekunden, Sommerzeit eingeschlossen */
export function berlin(j, m, t, h = 0, mi = 0) {
  const soll = Date.UTC(j, m - 1, t, h, mi);
  return soll - abstand(soll - abstand(soll));
}
/** n Kalendertage früher, gleiche Uhrzeit auf der Wanduhr */
export function tageZurueck(ms, n) { const x = teile(ms); return berlin(x.j, x.m, x.t - n, x.h, x.mi); }
export const tagNummer = ms => { const x = teile(ms); return Date.UTC(x.j, x.m - 1, x.t) / TAG; };

const zz = n => String(n).padStart(2, '0');
export const datum = ms => { const x = teile(ms); return `${TAGE[x.wt]} ${x.t}. ${MON[x.m - 1]}`; };
export const datumKurz = ms => { const x = teile(ms); return `${x.t}. ${MON[x.m - 1]}`; };
export const datumLang = ms => { const x = teile(ms); return `${TAGE_LANG[x.wt]}, ${x.t}. ${MONATE[x.m - 1]}`; };
export const wochentag = wt => TAGE_LANG[wt];
export const uhr = ms => { const x = teile(ms); return `${zz(x.h)}:${zz(x.mi)} Uhr`; };
const z = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
export const zahl = z;
export function dauer(min) {
  if (min % 10080 === 0) return z(min / 10080, 'Woche', 'Wochen');
  if (min % 1440 === 0) return z(min / 1440, 'Tag', 'Tage');
  if (min % 60 === 0) return z(min / 60, 'Stunde', 'Stunden');
  return z(min, 'Minute', 'Minuten');
}
export function relativ(ms, jetzt) {
  const d = tagNummer(ms) - tagNummer(jetzt);
  return d === 0 ? 'heute' : d === 1 ? 'morgen' : d === -1 ? 'gestern' : d > 0 ? `in ${d} Tagen` : `vor ${-d} Tagen`;
}
