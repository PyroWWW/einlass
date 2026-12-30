import test from 'node:test'; import assert from 'node:assert/strict';
import { standard, wirksam, setze, abweichungen, zuruecksetzen, plan, ruhig, verkaufsstart, zustand, sichtbar, pruefe, vorschau, PRESETS } from '../public/gemeinsam/regeln.js';
import { berlin, datum, uhr } from '../public/gemeinsam/zeit.js';
const spiel = (o = {}) => ({ id: 'w', gegner: 'VfL Wolfsburg', ort: 'aus', anstoss: berlin(2027, 1, 31, 13, 30), termin: { mit: berlin(2027, 1, 13, 10), dk: berlin(2027, 1, 13, 10), frei: berlin(2027, 1, 15, 10) }, ...o });
const frueh = berlin(2027, 1, 1, 12);
const zeiten = (S, g = spiel(), jetzt = frueh) => plan(S, g, jetzt).map(x => `${x.art} ${datum(x.zeit)} ${uhr(x.zeit)}`);

test('Voreinstellungen: Entspannt, Normal, Nichts verpassen', () => {
  const S = standard(); assert.equal(S.preset, 'normal');
  assert.deepEqual(zeiten(S), ['erin Di 12. Jan 10:00 Uhr', 'erin Mi 13. Jan 09:00 Uhr', 'start Mi 13. Jan 10:00 Uhr']);
  S.preset = 'entspannt'; assert.deepEqual(zeiten(S), ['erin Di 12. Jan 10:00 Uhr', 'start Mi 13. Jan 10:00 Uhr']);
  S.preset = 'alles'; const z = zeiten(S);
  assert.equal(z.filter(x => x.startsWith('erin')).length, 4); assert.equal(z.filter(x => x.startsWith('dran')).length, 5); assert.equal(z.at(-1), 'frei Fr 15. Jan 10:00 Uhr');
});
test('Drei Ebenen: Spiel vor Auswärts vor Allgemein', () => {
  const S = standard(), g = spiel();
  setze(S, 'aus', null, 'erin', [30]); assert.deepEqual(wirksam(S, 'aus').erin, [30]); assert.deepEqual(wirksam(S, 'heim').erin, [1440, 60]);
  assert.deepEqual(wirksam(S, 'spiel', g).erin, [30], 'Standard-Spiel folgt Auswärts');
  S.spiele[g.id] = { modus: 'eigene', o: {} }; setze(S, 'spiel', g, 'erin', [5]);
  assert.deepEqual(wirksam(S, 'spiel', g).erin, [5]); assert.deepEqual(abweichungen(S, 'spiel', g), ['erin']);
  setze(S, 'alle', null, 'start', false); assert.equal(S.preset, 'eigene'); assert.equal(wirksam(S, 'spiel', g).start, false, 'nicht geänderte Werte folgen weiter Allgemein');
  zuruecksetzen(S, 'spiel', g, 'erin'); assert.deepEqual(wirksam(S, 'spiel', g).erin, [30]); assert.deepEqual(abweichungen(S, 'spiel', g), []);
});
test('Zurück auf den geerbten Wert gilt nicht mehr als Abweichung', () => {
  const S = standard(); setze(S, 'heim', null, 'frei', true); assert.deepEqual(abweichungen(S, 'heim'), ['frei']); setze(S, 'heim', null, 'frei', false); assert.deepEqual(abweichungen(S, 'heim'), []);
});
test('Voreinstellungen werden durch Anpassen nicht verändert', () => {
  const S = standard(); setze(S, 'alle', null, 'erin', [1]); assert.deepEqual(PRESETS.normal.erin, [1440, 60]); S.preset = 'normal'; assert.deepEqual(wirksam(S, 'aus').erin, [1440, 60]);
});
test('Aus für ein Spiel: keine Mitteilungen', () => { const S = standard(), g = spiel(); S.spiele[g.id] = { modus: 'aus', o: {} }; assert.deepEqual(plan(S, g, frueh), []); });
test('Ausgeblendete Heimspiele melden sich nicht, Pokal-Heimspiele schon', () => {
  const S = standard(); S.heimZeigen = false; const h = spiel({ ort: 'heim' });
  assert.equal(sichtbar(S, h), false); assert.deepEqual(plan(S, h, frueh), []); assert.equal(sichtbar(S, { ...h, pokal: true }), true); assert.equal(plan(S, { ...h, pokal: true }, frueh).length, 3); assert.equal(sichtbar(S, spiel()), true);
});
test('Ruhezeit über Mitternacht: Erinnerung kommt danach', () => {
  const S = standard(); const ziel = berlin(2027, 1, 13, 10);
  assert.equal(ruhig(S, berlin(2027, 1, 12, 23, 30), ziel), berlin(2027, 1, 13, 7)); assert.equal(ruhig(S, berlin(2027, 1, 13, 6, 59), ziel), berlin(2027, 1, 13, 7));
  assert.equal(ruhig(S, berlin(2027, 1, 13, 7), ziel), berlin(2027, 1, 13, 7)); assert.equal(ruhig(S, berlin(2027, 1, 12, 21, 59), ziel), berlin(2027, 1, 12, 21, 59));
  S.ruhe.an = false; assert.equal(ruhig(S, berlin(2027, 1, 12, 23, 30), ziel), berlin(2027, 1, 12, 23, 30));
});
test('Ruhezeit am Tag, z. B. Nachtschicht', () => { const S = standard(); Object.assign(S.ruhe, { von: '08:00', bis: '15:00' }); assert.equal(ruhig(S, berlin(2027, 1, 12, 9), Infinity), berlin(2027, 1, 12, 15)); });
test('Ruhezeit reicht über den Verkaufsstart: Erinnerung kommt vorher statt zu spät', () => {
  const S = standard(); S.ruhe.bis = '11:00'; assert.deepEqual(zeiten(S), ['erin Di 12. Jan 11:00 Uhr', 'erin Di 12. Jan 21:59 Uhr', 'start Mi 13. Jan 10:00 Uhr']);
});
test('Ausnahme für den Verkaufsstart', () => {
  const S = standard(); Object.assign(S.ruhe, { von: '09:30', bis: '12:00' });
  assert.ok(zeiten(S).includes('start Mi 13. Jan 10:00 Uhr')); S.ruhe.ausnahme = false; assert.ok(zeiten(S).includes('start Mi 13. Jan 12:00 Uhr'));
});
test('Ruhezeit am Tag der Zeitumstellung endet um 7 Uhr Ortszeit', () => { const S = standard(); assert.equal(ruhig(S, berlin(2027, 3, 27, 23), Infinity), berlin(2027, 3, 28, 7)); });
test('Zwei Erinnerungen, die auf dieselbe Minute fallen, werden eine', () => {
  const S = standard(); setze(S, 'alle', null, 'erin', [720, 660, 60]); // 22:00 und 23:00 Uhr, beide auf 7:00 Uhr
  assert.deepEqual(zeiten(S), ['erin Mi 13. Jan 07:00 Uhr', 'erin Mi 13. Jan 09:00 Uhr', 'start Mi 13. Jan 10:00 Uhr']);
});
test('Schlüssel hängen am Termin: neuer Termin, neue Schlüssel', () => {
  const S = standard(), a = plan(S, spiel(), frueh).map(x => x.schluessel), g = spiel(); g.termin = { ...g.termin, mit: berlin(2027, 1, 14, 10) };
  const b = plan(S, g, frueh).map(x => x.schluessel); assert.equal(new Set([...a, ...b]).size, 6); assert.deepEqual(a, plan(S, spiel(), frueh + 1000).map(x => x.schluessel));
});
test('Dranbleiben: Abstand und Anzahl, erste Meldung zählt mit', () => {
  const S = standard(); setze(S, 'alle', null, 'dran', true); setze(S, 'alle', null, 'abstand', 10); setze(S, 'alle', null, 'anzahl', 3);
  assert.deepEqual(zeiten(S).slice(-3), ['start Mi 13. Jan 10:00 Uhr', 'dran Mi 13. Jan 10:10 Uhr', 'dran Mi 13. Jan 10:20 Uhr']);
  setze(S, 'alle', null, 'start', false); assert.ok(!zeiten(S).some(x => /dran|start/.test(x)));
});
test('Welcher Verkauf zählt: Mitglied, Dauerkarte, frei', () => {
  const S = standard(), g = spiel({ termin: { mit: 1, dk: null, frei: 3 } }); assert.equal(verkaufsstart(S, g), 1); S.verkauf = 'dk'; assert.equal(verkaufsstart(S, g), 3, 'Dauerkarte ohne eigene Phase kauft im freien Verkauf'); S.verkauf = 'frei'; assert.equal(verkaufsstart(S, g), 3);
});
test('Freier Verkauf wird nicht doppelt gemeldet, wenn er ohnehin der eigene Start ist', () => {
  const S = standard(); S.preset = 'alles'; S.verkauf = 'frei'; assert.equal(plan(S, spiel(), frueh).filter(x => x.art === 'frei').length, 0);
});
test('Zustände: geschätzt, bestätigt, läuft, vergriffen, unklar, kein Verkauf', () => {
  const S = standard(), n = frueh; assert.equal(zustand(S, spiel(), n), 'bestaetigt'); assert.equal(zustand(S, spiel(), berlin(2027, 1, 13, 10)), 'laeuft');
  assert.equal(zustand(S, spiel({ termin: null, schaetzung: { mit: 5 } }), n), 'geschaetzt'); assert.equal(zustand(S, spiel({ termin: null, schaetzung: null }), n), 'offen');
  assert.equal(zustand(S, spiel({ termin: { mit: null, unklar: 'widerspruch' } }), n), 'unklar'); assert.equal(zustand(S, spiel({ termin: { mit: 1, vergriffen: true } }), n), 'vergriffen');
  S.verkauf = 'frei'; assert.equal(zustand(S, spiel({ termin: { mit: 1, dk: 1, frei: null, keinFrei: true } }), n), 'keinfrei');
});
test('Geschätzte, unklare und vergriffene Spiele lösen keine Verkaufs-Erinnerung aus', () => {
  const S = standard(); for (const t of [null, { mit: null, unklar: 'x' }, { ...spiel().termin, vergriffen: true }]) assert.deepEqual(plan(S, spiel({ termin: t, schaetzung: { mit: berlin(2027, 1, 13, 10) } }), frueh), []);
});
test('Vorschau zählt nur, was noch kommt', () => {
  const S = standard(); assert.match(vorschau(S, spiel(), frueh).satz, /^Du bekommst für dieses Spiel 3 Mitteilungen:/); assert.match(vorschau(S, spiel(), berlin(2027, 1, 13, 9, 30)).satz, /1 Mitteilung:/);
  assert.match(vorschau(S, spiel(), berlin(2027, 1, 13, 11)).satz, /läuft schon/); assert.match(vorschau(S, spiel({ termin: null, schaetzung: { mit: 1 } }), frueh).satz, /sobald der Termin bestätigt ist/);
});
test('Einstellungen vom Gerät werden streng geprüft', () => {
  const S = standard(); assert.deepEqual(pruefe(JSON.parse(JSON.stringify(S))), S);
  const b = pruefe({ preset: 'hack', verkauf: 7, ruhe: { an: 'ja', von: '99:99', bis: '07:00' }, eigene: { erin: ['x', -5, 60, 60, 1e9, 1440], abstand: 0, anzahl: 999 }, aus: { boese: 1, start: false, __proto__: { x: 1 } }, spiele: { '<img>': { modus: 'aus' }, 81234: { modus: 'aus', o: {} } }, heimZeigen: 'x' });
  assert.equal(b.preset, 'normal'); assert.equal(b.verkauf, 'mit'); assert.equal(b.ruhe.von, '22:00'); assert.deepEqual(b.eigene.erin, [1440, 60]); assert.equal(b.eigene.abstand, 5); assert.equal(b.eigene.anzahl, 6); assert.deepEqual(b.aus, { start: false }); assert.deepEqual(Object.keys(b.spiele), ['81234']); assert.equal(b.heimZeigen, true);
  assert.deepEqual(pruefe(null), standard());
});
