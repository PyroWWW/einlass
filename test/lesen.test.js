import test from 'node:test'; import assert from 'node:assert/strict';
import { leseArtikel, leseRss, leseLinks, istTicketMeldung, uebernehmen } from '../src/lesen.js';
import { berlin, teile } from '../public/gemeinsam/zeit.js';
import { MELDUNGEN } from './daten/meldungen.js';
import { SPIELE, seite } from './daten/hilfe.js';
const wand = t => { if (t == null) return t ?? null; const x = teile(t), p = n => String(n).padStart(2, '0'); return `${x.j}-${p(x.m)}-${p(x.t)} ${p(x.h)}:${p(x.mi)}`; };
for (const m of MELDUNGEN) test('Meldung: ' + m.name, () => {
  const r = leseArtikel(seite(m), SPIELE);
  assert.deepEqual(Object.keys(r.spiele).sort(), Object.keys(m.ist).sort());
  for (const [id, soll] of Object.entries(m.ist)) for (const [k, v] of Object.entries(soll))
    assert.deepEqual(['mit', 'dk', 'frei'].includes(k) ? wand(r.spiele[id][k]) : r.spiele[id][k], v, `${id}.${k}`);
  for (const s of Object.values(r.spiele)) assert.equal(s.unklar, undefined);
});
const basis = MELDUNGEN[0], mitText = (kurz, ...text) => leseArtikel(seite({ ...basis, kurz, text: ['Am Freitag, den 15. Januar, sind wir bei Arminia Bielefeld zu Gast.', ...text] }), SPIELE).spiele.bielefeld;
test('Falscher Wochentag: nicht raten, sondern unklar', () => {
  const s = mitText('Der Verkauf für Bielefeld startet bald.', 'Mitglieder können sich ab Donnerstag, den 16. Dezember, 10 Uhr, Tickets sichern.');
  assert.equal(s.unklar, 'wochentag'); assert.equal(s.mit, null);
});
test('Zwei verschiedene Termine in einer Meldung: unklar', () => {
  const s = mitText('Der Ticketverkauf für Bielefeld startet am Mittwoch, den 16. Dezember.', 'Mitglieder können sich ab Donnerstag, den 17. Dezember, 10 Uhr, Tickets sichern.');
  assert.equal(s.unklar, 'widerspruch'); assert.equal(s.mit, null);
});
test('Ticketmeldung ganz ohne Termin: unklar', () => assert.equal(mitText('Der Ticketverkauf für Bielefeld startet in Kürze.').unklar, 'kein-termin'));
test('Termin nach dem Spiel ist unplausibel: unklar', () => assert.equal(mitText('Info', 'Mitglieder können sich ab Mittwoch, den 20. Januar, 10 Uhr, Tickets sichern.').unklar, 'unplausibel'));
test('Verschobener Verkauf ohne neuen Termin: unklar', () => {
  const s = leseArtikel(seite({ ...basis, titel: 'Ticketverkauf für Bielefeld verschoben', kurz: 'Der Ticketverkauf für das Spiel in Bielefeld wird verschoben.', text: ['Am Freitag, den 15. Januar, sind wir dort zu Gast. Der für Mittwoch, den 16. Dezember, 10 Uhr, geplante Verkauf für Mitglieder startet später.'] }), SPIELE).spiele.bielefeld;
  assert.equal(s.unklar, 'verschoben'); assert.equal(s.mit, null);
});
test('Zwei Termine in einem Satz landen in der richtigen Phase', () => {
  const s = mitText('Info', 'Mitglieder können ab Mittwoch, den 16. Dezember, 10 Uhr, kaufen, der freie Verkauf beginnt am Freitag, den 18. Dezember, 12 Uhr.');
  assert.equal(wand(s.mit), '2026-12-16 10:00'); assert.equal(wand(s.frei), '2026-12-18 12:00');
});
test('Umgebaute Seite wird als Fehler gemeldet', () => assert.throws(() => leseArtikel('<html><body>Hallo</body></html>', SPIELE), /Aufbau/));
test('Feed lesen und Ticketmeldungen erkennen', () => {
  const item = (t, l) => `<item><title>${t}</title><link>${l}</link><description>x</description></item>`;
  const u = 'https://www.hannover96.de/newscenter/news/details/';
  const r = leseRss('<rss><channel>' + item('Ticketverkauf f&uuml;r Kiel &amp; Co', u + '1-a.html') + item('B', u + '2-b.html') + item('C', u + '3-c.html') + item('D', 'https://boese.example/x') + item('E', u + '5-e.html') + item('F', u + '6-f.html') + '</channel></rss>');
  assert.equal(r[0].titel, 'Ticketverkauf für Kiel & Co'); assert.equal(r.length, 5);
  assert.throws(() => leseRss('<html>Wartung</html>'), /Feed/);
  for (const t of ['Ticketverkauf für Kiel startet am Mittwoch', 'Tickets für Darmstadt ab Montag erhältlich', 'Alle Tickets vergriffen: 96-Team reist zum Derby', 'Der Ticket-Vorverkauf für Darmstadt']) assert.ok(istTicketMeldung(t), t);
  for (const t of ['Pre-Sale für die 96-Trading-Cards startet', 'Neun Heimspiele, eine Karte: Sichert Euch die Rückrundendauerkarte', 'Lüttjes vom Tage', '96 bezwingt Kaiserslautern']) assert.ok(!istTicketMeldung(t), t);
});
test('Nur Links zum Verein werden übernommen', () => {
  const l = leseLinks('<a href="/newscenter/news/details/1-ticketverkauf-fuer-x.html" title="T">T</a><a href="https://www.hannover96.de/newscenter/news/details/2-b.html">B</a><a href="https://boese.example/newscenter/news/details/3.html">x</a>');
  assert.deepEqual(l.map(x => x.url), ['https://www.hannover96.de/newscenter/news/details/1-ticketverkauf-fuer-x.html', 'https://www.hannover96.de/newscenter/news/details/2-b.html']);
});
const T = (o = {}) => ({ mit: berlin(2026, 12, 16, 10), dk: berlin(2026, 12, 16, 10), frei: berlin(2026, 12, 18, 10), stand: berlin(2026, 12, 14), quelle: 'a', ...o });
test('Übernehmen: neu, unverändert, geändert', () => {
  assert.equal(uebernehmen(null, T()).art, 'neu'); assert.equal(uebernehmen(T(), T()).art, null);
  const r = uebernehmen(T(), T({ mit: berlin(2026, 12, 17, 10), stand: berlin(2026, 12, 15) })); assert.equal(r.art, 'anders'); assert.equal(r.termin.mit, berlin(2026, 12, 17, 10));
});
test('Übernehmen: ältere Meldung überschreibt keine neuere', () => {
  const r = uebernehmen(T({ stand: berlin(2026, 12, 15) }), T({ mit: berlin(2026, 12, 1, 10), stand: berlin(2026, 12, 1), quelle: 'b' })); assert.equal(r.art, null); assert.equal(r.termin.mit, T().mit);
});
test('Übernehmen: Meldung „vergriffen“ ohne Termin behält den bekannten Termin', () => {
  const r = uebernehmen(T(), { mit: null, dk: null, frei: null, vergriffen: true, stand: berlin(2026, 12, 16), quelle: 'b' }); assert.equal(r.art, null); assert.equal(r.termin.mit, T().mit); assert.equal(r.termin.vergriffen, true);
});
test('Übernehmen: fehlende Uhrzeit überschreibt keine bekannte', () => {
  const r = uebernehmen(T({ mit: berlin(2026, 12, 16, 11) }), T({ ohneZeit: ['mit', 'dk', 'frei'], stand: berlin(2026, 12, 18) })); assert.equal(r.art, null); assert.equal(r.termin.mit, berlin(2026, 12, 16, 11)); assert.ok(!r.termin.ohneZeit?.length);
});
test('Übernehmen: plötzlich unklar meldet eine Änderung, danach wieder klar ebenso', () => {
  const u = uebernehmen(T(), { mit: null, dk: null, frei: null, unklar: 'verschoben', stand: berlin(2026, 12, 15), quelle: 'a' }); assert.equal(u.art, 'anders'); assert.equal(u.termin.unklar, 'verschoben');
  const w = uebernehmen(u.termin, T({ mit: berlin(2026, 12, 20, 10), stand: berlin(2026, 12, 16) })); assert.equal(w.art, 'anders'); assert.equal(w.termin.unklar, undefined);
  assert.equal(uebernehmen(T(), { mit: null, dk: null, frei: null, unklar: 'kein-termin', stand: berlin(2026, 12, 15), quelle: 'z' }).termin.unklar, undefined);
});
