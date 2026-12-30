import test from 'node:test'; import assert from 'node:assert/strict';
import { berlin, teile, tageZurueck, datum, uhr, dauer, relativ } from '../public/gemeinsam/zeit.js';
const iso = t => new Date(t).toISOString().slice(0, 16);
test('Winterzeit und Sommerzeit werden richtig umgerechnet', () => {
  assert.equal(iso(berlin(2027, 1, 13, 10)), '2027-01-13T09:00');
  assert.equal(iso(berlin(2026, 7, 17, 10)), '2026-07-17T08:00');
});
test('Tage der Zeitumstellung 2026/27', () => {
  assert.equal(iso(berlin(2026, 10, 25, 1)), '2026-10-24T23:00');
  assert.equal(iso(berlin(2026, 10, 25, 10)), '2026-10-25T09:00');
  assert.equal(iso(berlin(2027, 3, 28, 1)), '2027-03-28T00:00');
  assert.equal(iso(berlin(2027, 3, 28, 10)), '2027-03-28T08:00');
});
test('Zwei Tage vorher bleibt 10 Uhr, auch über die Zeitumstellung', () => {
  const start = berlin(2027, 3, 29, 10), vor = tageZurueck(start, 2);
  assert.equal(vor, berlin(2027, 3, 27, 10)); assert.equal((start - vor) / 36e5, 47);
});
test('Anzeige ist immer Berliner Zeit', () => {
  const t = berlin(2027, 1, 13, 10);
  assert.equal(datum(t), 'Mi 13. Jan'); assert.equal(uhr(t), '10:00 Uhr'); assert.equal(teile(t).wt, 3);
  assert.equal(datum(berlin(2027, 3, 3, 9)), 'Mi 3. März');
});
test('Dauer und Nähe in Klartext', () => {
  assert.deepEqual([10, 60, 90, 1440, 10080].map(dauer), ['10 Minuten', '1 Stunde', '90 Minuten', '1 Tag', '1 Woche']);
  const t = berlin(2027, 1, 13, 10);
  assert.equal(relativ(t, berlin(2027, 1, 13, 7)), 'heute'); assert.equal(relativ(t, berlin(2027, 1, 12, 23, 59)), 'morgen'); assert.equal(relativ(t, berlin(2027, 1, 10, 10)), 'in 3 Tagen');
});
