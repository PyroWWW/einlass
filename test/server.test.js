import test from 'node:test'; import assert from 'node:assert/strict';
import { welt, WOB, spiel, zeitWOB } from './daten/welt.js'; import { berlin, datum, uhr } from '../public/gemeinsam/zeit.js'; import { setze } from '../public/gemeinsam/regeln.js';
const wann = p => `${datum(p.um)} ${uhr(p.um)}`, kurz = L => L.map(p => `${wann(p)} | ${p.titel}`);
const F8 = berlin(2027, 1, 8, 14);
async function bereit(...namen) { const w = welt(); await w.bis(w.uhr + 5 * 6e4); const g = []; for (const n of namen) g.push(await w.anmelden(n)); return [w, ...g]; }
const stand = async w => (await w.api('/api/stand', { token: null })).json();
const wob = async w => (await stand(w)).spiele.find(s => s.id === '20');

test('Erster Lauf: Spielplan, Schätzungen, bekannte Termine, keine Mitteilungen', async () => {
  const [w] = await bereit(); const s = await stand(w);
  assert.deepEqual(s.spiele.map(x => x.gegner), ['DSC Arminia Bielefeld', 'VfL Wolfsburg', 'SV Darmstadt 98', 'VfL Bochum']);
  assert.equal(datum(s.spiele[0].termin.mit), 'Mi 16. Dez'); assert.match(s.spiele[0].termin.quelle, /^https:\/\/www\.hannover96\.de\//);
  assert.equal(datum(s.spiele[1].schaetzung.mit), 'Mi 13. Jan'); assert.equal(s.spiele[1].termin, null); assert.deepEqual(s.spiele.map(x => x.genau), [true, true, true, false]);
  assert.ok(s.pruefung.ok); assert.equal(s.pruefung.fehler, null); assert.equal(w.pushes.length, 0); assert.ok(!/privat|"d":/.test(JSON.stringify(s)));
});
test('Voller Ablauf Normal: Termin bestätigt, zwei Erinnerungen, Verkaufsstart, jede genau einmal', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 20));
  const L = a.meine(); assert.equal(L.length, 4, kurz(L).join('\n')); assert.match(L[0].titel, /^Termin bestätigt: Wolfsburg$/); assert.match(L[0].text, /Mi 13\. Jan, 10:00 Uhr/); assert.ok(L[0].um - F8 <= 36e5 + 6e4);
  assert.deepEqual(L.slice(1).map(wann), ['Di 12. Jan 10:00 Uhr', 'Mi 13. Jan 09:00 Uhr', 'Mi 13. Jan 10:00 Uhr']); assert.match(L[3].titel, /^Verkauf läuft: Wolfsburg$/); assert.equal(L[3].spiel, '20'); assert.ok(L[3].um - berlin(2027, 1, 13, 10) < 5000);
  const x = await wob(w); assert.equal(uhr(x.termin.mit), '10:00 Uhr'); assert.match(x.termin.quelle, /wolfsburg/);
});
test('Jedes Gerät hat eigene Einstellungen', async () => {
  const [w, a, b] = await bereit('anna', 'bernd'); setze(b.einst, 'alle', null, 'erin', [30]); setze(b.einst, 'alle', null, 'neu', false); await b.speichern();
  await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 14)); assert.equal(a.meine().length, 4); assert.deepEqual(b.meine().map(wann), ['Mi 13. Jan 09:30 Uhr', 'Mi 13. Jan 10:00 Uhr']);
});
test('Neustart des Servers mitten im Ablauf: nichts doppelt, nichts verloren', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB());
  for (const t of [berlin(2027, 1, 9), berlin(2027, 1, 12, 10, 0) + 1, berlin(2027, 1, 13, 9, 30), berlin(2027, 1, 13, 10, 0) + 500, berlin(2027, 1, 14)]) { await w.bis(t); w.neu(); }
  await w.bis(berlin(2027, 1, 15)); assert.equal(a.meine().length, 4, kurz(a.meine()).join('\n'));
});
test('Gleichzeitiges Wecken verschickt nicht doppelt', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 13, 9, 59)); const vorher = a.meine().length; w.uhr = berlin(2027, 1, 13, 10) + 1; await Promise.all([w.kern.tick(), w.kern.tick(), w.kern.tick(), a.speichern()]); assert.equal(a.meine().length, vorher + 1);
});
test('Termin geändert: alte Erinnerungen weg, neue geplant', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 12, 12)); assert.equal(a.meine().length, 2);
  Object.assign(w.meldungen[0], { titel: 'Ticketverkauf für Wolfsburg startet am Donnerstag', kurz: 'Der Ticketverkauf für unser Auswärtsspiel beim VfL Wolfsburg beginnt am Donnerstag, den 14. Januar.', text: [WOB().text[0].replace('Mittwoch, den 13.', 'Donnerstag, den 14.')] });
  await w.bis(berlin(2027, 1, 16)); const L = a.meine().slice(2); assert.match(L[0].titel, /^Termin geändert: Wolfsburg/); assert.match(L[0].text, /Do 14\. Jan.*statt.*Mi 13\. Jan/); assert.deepEqual(L.slice(1).map(wann), ['Mi 13. Jan 10:00 Uhr', 'Do 14. Jan 09:00 Uhr', 'Do 14. Jan 10:00 Uhr']); assert.match(L[1].titel, /Morgen/);
});
test('Verkauf verschoben ohne neuen Termin: Bescheid, danach keine Erinnerungen', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 11, 12)); Object.assign(w.meldungen[0], { titel: 'Ticketverkauf für Wolfsburg verschoben', kurz: 'Der Ticketverkauf für das Spiel in Wolfsburg wird verschoben.', text: ['Am Sonntag, den 31. Januar, um 13.30 Uhr spielen wir dort.'] });
  await w.bis(berlin(2027, 1, 16)); const L = a.meine().slice(1); assert.equal(L.length, 1, kurz(L).join('\n')); assert.match(L[0].titel, /verschoben/); assert.equal((await wob(w)).termin.unklar, 'verschoben');
});
test('Unklarer Termin: anzeigen und Bescheid geben, nicht raten', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB({ text: [WOB().text[0].replace('Mittwoch, den 13.', 'Donnerstag, den 13.')] })); await w.bis(berlin(2027, 1, 9)); const x = await wob(w); assert.equal(x.termin.unklar, 'wochentag'); assert.equal(x.termin.mit, null); assert.deepEqual(a.meine().map(p => p.titel), ['Termin unklar: Wolfsburg']);
  w.meldungen[0] = WOB(); await w.bis(berlin(2027, 1, 10)); assert.equal((await wob(w)).termin.unklar, undefined); assert.match(a.meine()[1].titel, /Termin bestätigt/);
});
test('Vergriffen: Zustand sichtbar, spätere Erinnerungen entfallen', async () => {
  const [w, , b] = await bereit('anna', 'bernd'); b.einst.verkauf = 'frei'; await b.speichern(); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 13, 10, 5)); w.meldungen[0] = { ...WOB(), teaser: 'Alle Tickets vergriffen:' }; await w.bis(berlin(2027, 1, 16));
  assert.equal((await wob(w)).termin.vergriffen, true); assert.deepEqual(b.meine().map(p => p.titel), ['Termin bestätigt: Wolfsburg', 'Vergriffen: Wolfsburg']);
});
test('Ruhezeit: nächtliche Neuigkeit kommt um 7 Uhr', async () => {
  const [w, a] = await bereit('anna'); a.einst.ruhe.von = '13:00'; await a.speichern(); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 9, 12)); assert.deepEqual(a.meine().map(wann), ['Sa 9. Jan 07:00 Uhr']);
});
test('Dranbleiben: meldet sich wiederholt und hört nach Bestätigung auf', async () => {
  const [w, a, b] = await bereit('anna', 'bernd'); for (const g of [a, b]) { g.einst.preset = 'alles'; await g.speichern(); } await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 13, 10, 11)); const start = berlin(2027, 1, 13, 10);
  const seit = g => g.meine().filter(p => p.um >= start); assert.equal(seit(a).length, 3); assert.equal(new Set(seit(a).map(p => p.tag)).size, 3);
  assert.equal((await w.api('/api/gesehen', { method: 'POST', token: a.token, body: { spiele: ['20'] } })).status, 200); await w.bis(berlin(2027, 1, 14)); assert.equal(seit(a).length, 3); assert.equal(seit(b).length, 6);
  const me = await (await w.api('/api/geraet', { token: a.token })).json(); assert.deepEqual(me.gesehen, { 20: start });
});
test('Zwei Spiele mit gleichem Verkaufsstart: eine gemeinsame Mitteilung', async () => {
  const w = welt(); w.plan.push(spiel(30, 30, 'H96', 'KSC', berlin(2027, 2, 14, 13, 30)), spiel(1030, 30, 'A', 'B', berlin(2027, 2, 13, 13)));
  await w.bis(w.uhr + 3e5); const a = await w.anmelden('anna'); await w.bis(F8);
  w.meldungen.push(WOB({ teaser: 'Zwei Heimspiele:', titel: 'Tickets für Darmstadt und Karlsruhe', kurz: 'Der Ticketverkauf für unsere Heimspiele gegen Darmstadt und Karlsruhe startet am Mittwoch, den 13. Januar.', text: ['Am Freitag, den 5. Februar, kommt Darmstadt, am Sonntag, den 14. Februar, Karlsruhe. Mitglieder können sich ab Mittwoch, den 13. Januar, 10 Uhr, Tickets sichern.'] }));
  await w.bis(berlin(2027, 1, 14)); assert.equal(a.meine().length, 4, kurz(a.meine()).join('\n')); assert.equal(a.meine()[3].titel, 'Verkauf läuft: Darmstadt und Karlsruhe'); assert.deepEqual(a.meine()[3].spiele, ['21', '30']);
});
test('Spiel genau terminiert und verlegt', async () => {
  const [w, a] = await bereit('anna'); await w.bis(berlin(2027, 1, 5)); w.plan.at(-2).matchDateTimeUTC = new Date(berlin(2027, 2, 27, 13)).toISOString(); await w.bis(berlin(2027, 1, 6, 12)); assert.equal(a.meine().length, 1); assert.equal(a.meine()[0].titel, 'Genau terminiert: Bochum'); assert.match(a.meine()[0].text, /Sa 27\. Feb, 13:00 Uhr/); assert.equal((await stand(w)).spiele.at(-1).genau, true);
});
test('Neue Schätzung nur auf Wunsch, mehrere Spiele zusammengefasst', async () => {
  const w = welt(), d = berlin(2027, 3, 14, 13, 30); w.plan.push(spiel(26, 26, 'KSC', 'H96', d), spiel(1026, 26, 'A', 'B', d)); await w.bis(w.uhr + 3e5); const a = await w.anmelden('anna'), b = await w.anmelden('bernd'); setze(b.einst, 'alle', null, 'schaetz', true); setze(b.einst, 'alle', null, 'term', false); await b.speichern();
  for (const s of w.plan) if (s.group.groupOrderID === 24 || s.group.groupOrderID === 26) s.matchDateTimeUTC = new Date(Date.parse(s.matchDateTimeUTC) + 7 * 864e5).toISOString();
  await w.bis(berlin(2027, 1, 6)); assert.deepEqual(b.meine().map(p => p.titel), ['Neue Schätzung: Bochum und Karlsruhe']); assert.ok(!a.meine().some(p => /Schätzung/.test(p.titel)));
});
test('Neue Geräte bekommen nichts Altes nachgeliefert', async () => {
  const [w] = await bereit(); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 13, 10, 20)); const c = await w.anmelden('clara'); await w.bis(berlin(2027, 1, 14)); assert.deepEqual(kurz(c.meine()), []);
});
test('Geänderte Einstellungen lösen keine verpassten Erinnerungen aus und verschlucken keinen Verkaufsstart', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 13, 9, 55)); setze(a.einst, 'alle', null, 'erin', [60, 10]); await a.speichern(); const n = a.meine().length; await w.bis(berlin(2027, 1, 13, 9, 59)); assert.equal(a.meine().length, n);
  w.uhr = berlin(2027, 1, 13, 10) + 2; setze(a.einst, 'alle', null, 'frei', true); await a.speichern(); await w.kern.tick(); assert.equal(a.meine().filter(p => /Verkauf läuft/.test(p.titel)).length, 1);
});
test('Vorübergehender Push-Fehler: erneuter Versuch, genau eine Zustellung', async () => {
  const [w, a] = await bereit('anna'); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 13, 9, 59)); w.pushStatus = 503; await w.bis(berlin(2027, 1, 13, 10, 3)); w.pushStatus = 201; await w.bis(berlin(2027, 1, 14)); const L = a.meine().filter(p => /läuft/.test(p.titel)); assert.equal(L.length, 1); assert.ok(L[0].um < berlin(2027, 1, 13, 10, 6));
});
test('Abgelaufenes Abo wird sichtbar und nicht weiter beschickt', async () => {
  const [w, a] = await bereit('anna'); w.pushStatus = 410; assert.equal((await (await w.api('/api/test', { method: 'POST', token: a.token })).json()).status, 'weg'); assert.equal((await (await w.api('/api/geraet', { token: a.token })).json()).push, 'weg'); w.pushStatus = 201; assert.equal((await a.speichern()).push, 'aktiv');
});
test('Push-Dienst lehnt unsere Anmeldung ab: Gerät bleibt aktiv, später neuer Versuch', async () => {
  const [w, a] = await bereit('anna'); w.pushStatus = 403; assert.equal((await (await w.api('/api/test', { method: 'POST', token: a.token })).json()).status, 'spaeter'); assert.equal((await (await w.api('/api/geraet', { token: a.token })).json()).push, 'aktiv');
});
test('Neue Push-Adresse ohne Einstellungen behält die gespeicherten', async () => {
  const [w, a] = await bereit('anna'); a.einst.preset = 'alles'; await a.speichern(); assert.equal((await w.api('/api/geraet', { method: 'PUT', token: a.token, body: { abo: a.abo } })).status, 200); assert.equal(JSON.parse(w.sql.exec('SELECT einst FROM geraete').toArray()[0].einst).preset, 'alles');
});
test('Vereinsseite gestört: Fehler anzeigen, letzten Stand behalten, nicht drängeln', async () => {
  const [w] = await bereit(); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 8, 16)); w.stoerung = u => /hannover96/.test(u) ? new Response('nein', { status: 403 }) : null; const n = w.abrufe.length, um = w.uhr; await w.bis(um + 6 * 36e5); const s = await stand(w);
  assert.match(s.pruefung.fehler, /403/); assert.ok(s.pruefung.ok < um + 1 && s.pruefung.versuch > um); assert.equal(datum(s.spiele.find(x => x.id === '20').termin.mit), 'Mi 13. Jan'); assert.ok(w.abrufe.slice(n).filter(x => /hannover96/.test(x.u)).length <= 14); w.stoerung = null; await w.bis(w.uhr + 3 * 36e5); assert.equal((await stand(w)).pruefung.fehler, null);
});
test('Umgebaute Meldung erscheint als Hinweis mit Link', async () => {
  const [w] = await bereit(); await w.bis(F8); w.meldungen.push(WOB({ html: '<html>neu gebaut</html>' })); await w.bis(berlin(2027, 1, 9)); const s = await stand(w); assert.equal(s.hinweise.length, 1); assert.match(s.hinweise[0].url, /wolfsburg/); assert.equal(s.spiele[1].termin, null);
});
test('Schonender Abruf: höchstens 90 Seiten der Vereinsseite am Tag, ehrlicher Name', async () => {
  const [w] = await bereit(); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 11)); const n = w.abrufe.length; await w.bis(berlin(2027, 1, 12)); const L = w.abrufe.slice(n).filter(x => /hannover96/.test(x.u)); assert.ok(L.length >= 16 && L.length <= 90, String(L.length)); assert.ok(L.every(x => /EinlassBot/.test(x.kopf['user-agent']) && !/@/.test(x.kopf['user-agent'])));
});
test('Spielplan leer oder gestört: vorhandene Spiele bleiben', async () => { const [w] = await bereit(); w.plan = []; await w.bis(berlin(2027, 1, 7)); assert.equal((await stand(w)).spiele.length, 4); });
test('Viele Geräte: alle werden trotz Gratis-Grenze pro Aufruf beliefert', async () => {
  const [w] = await bereit(); const g = []; for (let i = 0; i < 70; i++) g.push(await w.anmelden('g' + i)); await w.bis(F8); w.meldungen.push(WOB()); await w.bis(berlin(2027, 1, 13, 9, 59, 0)); w.pushes.length = 0; let groesste = 0; const alt = w.kern.tick.bind(w.kern); w.kern.tick = async () => { const n = w.abrufe.length; await alt(); groesste = Math.max(groesste, w.abrufe.length - n); };
  await w.bis(berlin(2027, 1, 13, 10, 1)); assert.equal(w.pushes.length, 70); assert.ok(groesste <= 45, String(groesste)); assert.ok(Math.max(...w.pushes.map(p => p.um)) < berlin(2027, 1, 13, 10) + 1e4);
});
test('API: ohne Ausweis kein Zugriff, Unsinn wird abgelehnt', async () => {
  const [w, a] = await bereit('anna'); const st = async (p, o) => (await w.api(p, o)).status;
  assert.equal(await st('/api/geraet', { token: null }), 401); assert.equal(await st('/api/geraet', { token: 'kurz' }), 401); assert.equal(await st('/api/geraet', { method: 'PUT', body: 'kaputt{' }), 400); assert.equal(await st('/api/geraet', { method: 'PUT', body: { einst: {}, abo: { endpoint: 'https://evil.example/x', keys: {} } } }), 400); assert.equal(await st('/api/geraet', { method: 'PUT', body: 'x'.repeat(40000) }), 413); assert.equal(await st('/api/gibtsnicht'), 404); assert.equal(await st('/api/geraet', { token: 'b'.repeat(43) }), 404);
  assert.equal(await st('/api/test', { method: 'POST', token: a.token }), 200); assert.equal(await st('/api/test', { method: 'POST', token: a.token }), 429); assert.equal(await st('/api/geraet', { method: 'DELETE', token: a.token }), 200); assert.equal(await st('/api/geraet', { token: a.token }), 404);
  assert.ok(!JSON.stringify(w.sql.exec('SELECT * FROM geraete').toArray()).includes(a.token));
});
test('Alle Wappen sind wenige Minuten nach dem ersten Start da, langsam nacheinander geladen', async () => {
  const w = welt(); await w.bis(w.uhr + 2 * 6e4); for (const id of [55, 83, 131, 118, 129]) assert.equal((await w.api('/wappen/' + id, { token: null })).status, 200, String(id)); const L = w.abrufe.filter(x => /wikimedia/.test(x.u)); assert.equal(L.length, 5);
});
test('Wappen kommen vom eigenen Server, mit sicheren Kopfzeilen', async () => {
  const [w] = await bereit(); await w.bis(berlin(2027, 1, 4, 18)); const r = await w.api('/wappen/131', { token: null }); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/svg+xml'); assert.match(r.headers.get('content-security-policy'), /default-src 'none'/); assert.equal((await w.api('/wappen/999', { token: null })).status, 404);
});
void zeitWOB;
