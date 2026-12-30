// Frühere Verkaufsstarts: Grundlage der Schätzung und Startwerte für den ersten Lauf.
import { berlin } from '../public/gemeinsam/zeit.js';

// Geprüft an den Meldungen auf hannover96.de. [Gegner, Ort, Spieltag, Vorverkauf, freier Verkauf, Dauerkarte (falls eigene Phase)]
export const LISTE = [
  ['Magdeburg', 'aus', '2026-01-30', '2026-01-14', '2026-01-16'], ['Schalke', 'aus', '2026-03-15', '2026-02-18', '2026-02-20'], ['Darmstadt', 'aus', '2026-04-11', '2026-03-18', '2026-03-20'],
  ['Karlsruhe', 'aus', '2026-04-25', '2026-04-01', '2026-04-03'], ['Bochum', 'aus', '2026-05-09', '2026-04-15', '2026-04-17'], ['Nürnberg', 'heim', '2026-05-17', '2026-04-08', '2026-04-10'],
  ['Cottbus', 'aus', '2026-08-09', '2026-07-17', null], ['Wolfsburg', 'heim', '2026-08-16', '2026-07-20', '2026-07-22'], ['Darmstadt', 'aus', '2026-08-30', '2026-08-10', '2026-08-12'],
  ['Karlsruhe', 'heim', '2026-09-04', '2026-08-05', '2026-08-07'], ['Nürnberg', 'aus', '2026-09-11', '2026-08-19', '2026-08-21'], ['Magdeburg', 'aus', '2026-10-10', '2026-09-30', '2026-10-02'],
  ['St. Pauli', 'heim', '2026-10-17', '2026-09-16', '2026-09-25', '2026-09-18'], ['Braunschweig', 'aus', '2026-10-25', '2026-10-14', '2026-10-16'], ['Dresden', 'heim', '2026-11-01', '2026-09-16', '2026-09-25', '2026-09-18'],
  ['Heidenheim', 'aus', '2026-11-08', '2026-10-21', '2026-10-23'], ['Fürth', 'heim', '2026-11-21', '2026-10-19', '2026-10-21'], ['Osnabrück', 'aus', '2026-11-28', '2026-11-11', null],
  ['Hertha', 'heim', '2026-12-05', '2026-11-04', '2026-11-13', '2026-11-06'], ['Kiel', 'aus', '2026-12-12', '2026-11-25', '2026-11-27'], ['Kaiserslautern', 'heim', '2026-12-20', '2026-11-04', '2026-11-13', '2026-11-06'],
  ['Bielefeld', 'aus', '2027-01-15', '2026-12-16', '2026-12-18'], ['Cottbus', 'heim', '2027-01-23', '2026-12-07', '2026-12-09'],
];

const N = 'https://www.hannover96.de/newscenter/news/details/';
const QUELLEN = {
  '2027-01-15': N + 'new6b200145548f8795761853-erstes-pflichtspiel-im-neuen-jahr-ticketverkauf-fuer-bielefeld-startet-am-mittwoch.html',
  '2027-01-23': N + 'new6b11728e8a053963450739-erstes-heimspiel-im-neuen-jahr-ticketverkauf-fuer-cottbus-startet-am-montag.html',
};
const um10 = s => s ? berlin(...s.split('-').map(Number), 10) : null;
/** Bereits vor dem ersten Lauf bekannte Termine kommender Spiele, je mit Quelle */
export function startTermin(ort, tag) {
  const x = LISTE.find(l => l[1] === ort && l[2] === tag), quelle = QUELLEN[tag]; if (!x || !quelle) return null;
  const mit = um10(x[3]); return { mit, dk: um10(x[5]) ?? (ort === 'aus' ? mit : null), frei: um10(x[4]), stand: mit - 7 * 864e5, quelle };
}
