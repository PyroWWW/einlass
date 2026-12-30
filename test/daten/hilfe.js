import { berlin } from '../../public/gemeinsam/zeit.js';
const s = (id, gegner, ort, ...t) => ({ id, gegner, ort, anstoss: berlin(...t) });
export const SPIELE = [
  s('cottbusA', 'Energie Cottbus', 'aus', 2026, 8, 9, 13, 30), s('nuernberg', '1. FC Nürnberg', 'aus', 2026, 9, 11, 18, 30), s('bochum', 'VfL Bochum', 'heim', 2026, 9, 20, 13, 30),
  s('pauli', 'FC St. Pauli', 'heim', 2026, 10, 17, 20, 30), s('braunschweig', 'Eintracht Braunschweig', 'aus', 2026, 10, 25, 13, 30), s('pokal', '1. FC Kaiserslautern', 'heim', 2026, 10, 28, 20, 45),
  s('dresden', 'Dynamo Dresden', 'heim', 2026, 11, 1, 13, 30), s('fuerth', 'SpVgg Greuther Fürth', 'heim', 2026, 11, 21, 13), s('osnabrueck', 'VfL Osnabrück', 'aus', 2026, 11, 28, 20, 30),
  s('hertha', 'Hertha BSC', 'heim', 2026, 12, 5, 20, 30), s('kiel', 'Holstein Kiel', 'aus', 2026, 12, 12, 13), s('lautern', '1. FC Kaiserslautern', 'heim', 2026, 12, 20, 13, 30),
  s('bielefeld', 'DSC Arminia Bielefeld', 'aus', 2027, 1, 15, 18, 30), s('cottbusH', 'Energie Cottbus', 'heim', 2027, 1, 23, 13), s('wolfsburg', 'VfL Wolfsburg', 'aus', 2027, 1, 31, 13, 30),
  s('bielefeldH', 'DSC Arminia Bielefeld', 'heim', 2027, 5, 23, 15, 30)];
// Nachbau des Seitenaufbaus von hannover96.de, ohne deren Inhalte
export const seite = m => `<!DOCTYPE html><html><head><title>Hannover 96</title></head><body><nav>Tickets am Montag, den 1. Februar</nav><div class="news news-single">
<h2 class="news-detail-content__teaser text-uppercase"><p>${m.teaser}</p></h2><h1 class="news-detail-content__title mt-1">${m.titel}</h1><div class="news-detail-content__bodytext"><p>${m.kurz}</p></div>
<time datetime="${m.stand}">${m.stand}</time><!-- <p>Mitglieder ab Montag, den 2. Februar, 10 Uhr</p> -->${m.text.map(t => `<div><p><strong>Zwischenzeile</strong><br>${t}</p></div>`).join('')}</div>
<div class="recent-news"><h3>News</h3>Freier Verkauf startet am Montag, den 1. Februar, 10 Uhr</div></body></html>`;
