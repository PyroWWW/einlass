import test from 'node:test'; import assert from 'node:assert/strict';
import { schaetze } from '../src/schaetzen.js'; import { berlin, datum, uhr } from '../public/gemeinsam/zeit.js';
const jetzt = berlin(2026, 12, 30, 12), g = (ort, ...t) => ({ id: 'x', gegner: 'X', ort, anstoss: berlin(...t) });
test('Auswärts: Wolfsburg wird auf Mittwoch, 13. Januar geschätzt', () => {
  const s = schaetze(g('aus', 2027, 1, 31, 13, 30), [], jetzt); assert.equal(datum(s.mit), 'Mi 13. Jan'); assert.equal(uhr(s.mit), '10:00 Uhr'); assert.equal(s.dk, s.mit); assert.equal(datum(s.frei), 'Fr 15. Jan');
  assert.equal(s.satz, 'Berechnet aus den letzten 6 Auswärtsspielen mit bekanntem Termin (Magdeburg, Braunschweig, Heidenheim, Osnabrück, Kiel, Bielefeld): Der Verkauf begann 10 bis 30 Tage vorher, im Mittel 17, immer mittwochs.');
});
test('Heimspiele haben eigene Werte', () => {
  const s = schaetze(g('heim', 2027, 3, 14, 13, 30), [], jetzt); assert.match(s.satz, /^Berechnet aus den letzten 6 Heimspielen .*Cottbus\): Der Verkauf begann 31 bis 47 Tage vorher, im Mittel 40, montags oder mittwochs\.$/); assert.ok(['Mo', 'Mi'].includes(datum(s.mit).slice(0, 2))); assert.ok(s.frei > s.mit);
});
test('Neu bestätigte Termine fließen ein und verdrängen den ältesten', () => {
  const neu = { id: 'n', gegner: 'VfL Wolfsburg', ort: 'aus', anstoss: berlin(2027, 1, 31, 13, 30), termin: { mit: berlin(2027, 1, 6, 10), frei: berlin(2027, 1, 8, 10) } };
  const s = schaetze(g('aus', 2027, 2, 12, 18, 30), [neu], jetzt); assert.match(s.satz, /Braunschweig, Heidenheim, Osnabrück, Kiel, Bielefeld, Wolfsburg/); assert.doesNotMatch(s.satz, /Magdeburg/);
});
test('Verstrichene Schätzung wird nicht heimlich verschoben, sondern markiert', () => { const s = schaetze(g('heim', 2027, 2, 5, 18, 30), [], berlin(2027, 1, 5, 12)); assert.equal(s.verstrichen, true); assert.ok(s.mit < berlin(2027, 1, 5)); });
test('Bekannte Termine doppelt in Liste und Daten zählen einmal', () => {
  const b = { id: 'b', gegner: 'DSC Arminia Bielefeld', ort: 'aus', anstoss: berlin(2027, 1, 15, 18, 30), termin: { mit: berlin(2026, 12, 16, 10), frei: null } };
  assert.equal(schaetze(g('aus', 2027, 1, 31, 13, 30), [b], jetzt).satz.match(/Bielefeld/g).length, 1);
});
