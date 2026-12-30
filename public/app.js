import { G, jetzt, istApp, istIOS, beiAenderung, starte, lade, einschalten, einstellungGeaendert, teste, gesehen } from './geraet.js';
import { wirksam, setze, abweichungen, zuruecksetzen, modus, sichtbar, verkaufsstart, phaseVon, zustand, vorschau, vorschauEbene } from './gemeinsam/regeln.js';
import { datum, datumKurz, datumLang, uhr, dauer, relativ, tagNummer, MINUTE, TAG } from './gemeinsam/zeit.js';
import { $, ruhe, EASE, go, sauber, morph, sheet, closeSheet, stapel, aufgehen, zugehen, randwischen } from './huelle.js';
import { wappen } from './wappen.js';
import { tor } from './tor.js';

const home = $('#home'), noti = $('#noti'), gameV = $('#game'), S = G.einst;
const SHOP = 'https://www.ticket-onlineshop.com/ols/h96/', VVK = 'https://www.hannover96.de/tickets/vorverkaufsstarts';
const UI = { mehr: false, ebene: 'alle', spiel: null };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const link = u => /^https:\/\/www\.hannover96\.de\//.test(u ?? '') ? esc(u) : VVK;
const alle = () => G.stand?.spiele ?? [], finde = id => alle().find(g => g.id === id);

/* ---------- Texte ---------- */
const NAME = { geschaetzt: 'Geschätzt', bestaetigt: 'Bestätigt', laeuft: 'Läuft', unklar: 'Unklar', vergriffen: 'Vergriffen', keinfrei: 'Nur Vorverkauf', offen: 'Offen' };
const UNKLAR = { wochentag: 'In der Meldung des Vereins passen Wochentag und Datum nicht zusammen.', widerspruch: 'Der Verein nennt verschiedene Termine.', unplausibel: 'Der genannte Termin passt nicht zum Spiel.', 'kein-termin': 'Die Meldung des Vereins nennt noch keinen Termin.', verschoben: 'Der Verkauf wurde verschoben. Einen neuen Termin gibt es noch nicht.', abgesagt: 'Der Verkauf wurde abgesagt.' };
const PHASE = { mit: 'bis zum Vorverkauf für Mitglieder', dk: 'bis zum Vorverkauf mit Dauerkarte', frei: 'bis zum freien Verkauf' };
const wann = t => { const r = relativ(t, jetzt()); return tagNummer(jetzt()) - tagNummer(t) > 6 ? `am ${datum(t)}, ${uhr(t)}` : `${r}, ${uhr(t)}`; };
const geprueft = () => { const p = G.stand?.pruefung; return p?.ok ? `Zuletzt geprüft ${wann(p.ok)}` : 'Noch nicht geprüft'; };
const schaetzung = g => g.schaetzung?.[S.verkauf] ?? g.schaetzung?.mit;
const vorbei = g => schaetzung(g) < jetzt();

/* ---------- Zeichen ---------- */
const glyph = s => `<svg class="gl" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.500" aria-hidden="true">${{ laeuft: '<path d="M5 2.500h6v11H5z" fill="var(--light)" stroke="none"/><path d="M2 13.500v-11h12v11M5 2.500v11M11 2.500v11"/>', bestaetigt: '<path d="M7 2.500h2v11H7z" fill="var(--light)" stroke="none"/><path d="M2 2.500h12v11H2zM7 2.500v11M9 2.500v11"/>', geschaetzt: '<path d="M2 2.500h12v11H2z" stroke-dasharray="2.200 1.800"/>', offen: '<path d="M2 2.500h12v11H2z" stroke-dasharray="2.200 1.800"/>', unklar: '<path d="M2 2.500h12v11H2zM8 5.500v3M8 10.200v.8"/>' }[s] ?? '<path d="M2 2.500h12v11H2zM8 2.500v11"/>'}</svg>`;
const I = p => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const chev = '<svg class="chev ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.500 10.500 8 6 12.500"/></svg>', haken = '<svg viewBox="0 0 16 16" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.500 8.500 6.500 11.500 12.500 5"/></svg>';
const warn = I('<path d="M12 4 2.800 20h18.400zM12 10v4.500M12 17.300v.2"/>'), glocke = I('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7 2.500 8h-17C3.500 16 6 15 6 9M10 20.500a2.200 2.200 0 0 0 4 0"/>'), plus = I('<path d="M6 12h12M12 6v12"/>'), minus = I('<path d="M6 12h12"/>'), kreuz = I('<path d="M7 7l10 10M17 7 7 17"/>'), zurueck = I('<path d="M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>');
const info = (ic, titel, text, extra = '') => `<div class="info">${ic}<div><p><b>${titel}</b></p>${text ? `<p>${text}</p>` : ''}${extra}</div></div>`;
/** Heimmannschaft steht links */
const duo = g => { const a = [55, 'Hannover 96', '96'], b = [g.gegnerId, esc(g.gegner), g.kurz]; return `<div class="duo">${(g.ort === 'heim' ? [a, b] : [b, a]).map(x => wappen(...x)).join('')}</div>`; };

/* ---------- Startseite ---------- */
const spielZeile = g => `${datum(g.anstoss)} · ${g.ort === 'aus' ? 'Auswärts' : 'Heim'}${g.pokal ? ' · Pokal' : ''}`;
function statusZeile(g, s) {
  if (s === 'laeuft') return 'seit ' + datumKurz(verkaufsstart(S, g));
  if (s === 'bestaetigt') return 'ab ' + datumKurz(verkaufsstart(S, g));
  if (s === 'geschaetzt') return vorbei(g) ? 'jederzeit möglich' : 'etwa ' + datumKurz(schaetzung(g));
  return { unklar: 'Quelle prüfen', vergriffen: 'keine Karten', keinfrei: 'nicht frei', offen: 'kein Termin' }[s];
}
const rest = t => { const l = t - jetzt(), d = Math.floor(l / TAG), h = Math.max(1, Math.ceil(l / 36e5)); return d ? [d, d === 1 ? 'Tag' : 'Tage'] : [h, h === 1 ? 'Stunde' : 'Stunden']; };
function hinweise() {
  const p = G.stand?.pruefung; let h = '';
  if (!istApp && istIOS) h += info(I('<path d="M12 15V4M8.500 7.500 12 4l3.500 3.500M7 11H5v9h14v-9h-2"/>'), 'Als App hinzufügen', '', '<ol><li>Tippe in Safari auf Teilen</li><li>Wähle „Zum Home-Bildschirm“</li><li>Öffne Einlass von dort</li></ol><p>Nur so kann dir Einlass Mitteilungen schicken.</p>');
  else if (G.push === 'aus') h += info(glocke, 'Mitteilungen sind noch aus', 'Schalte sie ein, damit du keinen Verkaufsstart verpasst.', '<button class="btn" data-a="einschalten">Einschalten</button>');
  else if (G.push === 'weg') h += info(glocke, 'Mitteilungen kommen nicht mehr an', 'Das iPhone hat die Verbindung beendet. Einmal neu einschalten genügt.', '<button class="btn" data-a="einschalten">Neu einschalten</button>');
  if (G.offline && G.stand) h += info(I('<path d="M3 3l18 18M8.500 15.500a5 5 0 0 1 5-1.300M5 12a10 10 0 0 1 4-2.300M19 12a10 10 0 0 0-5-2.700M12 19h.01"/>'), 'Keine Verbindung', `Du siehst den Stand von ${wann(G.stand.jetzt)}. Mitteilungen kommen, sobald dein iPhone wieder Netz hat.`);
  else if (p?.fehler && jetzt() - (p.ok ?? 0) > 3 * 36e5) h += info(warn, 'hannover96.de ist gerade nicht lesbar', `${p.ok ? `Seit ${wann(p.seit)}. Die Termine unten sind der letzte sichere Stand.` : 'Bisher hat kein Abruf geklappt.'} Neue Termine können fehlen.`, `<a href="${VVK}" target="_blank" rel="noopener">Beim Verein nachsehen</a>`);
  if (G.stand?.planFehler) h += info(warn, 'Spielplan nicht aktuell', 'OpenLigaDB antwortet gerade nicht. Verlegte Spiele können fehlen.');
  for (const x of G.stand?.hinweise ?? []) h += info(warn, 'Meldung nicht sicher lesbar', esc(x.titel), `<a href="${link(x.url)}" target="_blank" rel="noopener">Selbst lesen</a>`);
  return h;
}
function rHome() {
  const L = alle().filter(g => sichtbar(S, g) && g.anstoss > jetzt() - 2 * 36e5), neu = !G.stand || (!alle().length && !G.stand.pruefung);
  let h = `<header class="pad"><h1 class="title">Nächste Spiele</h1><p class="sub">${G.stand ? geprueft() : 'Spiele werden geladen'}</p></header>`;
  if (neu && G.geladen && G.offline) h += `<div class="empty"><div class="gate">${tor(0)}</div><h2>Keine Verbindung</h2><p>Einlass braucht einmal Internet, um die Spiele zu laden.</p><button class="btn q" data-a="neu">Erneut versuchen</button></div>`;
  else if (neu) h += `<div class="next" aria-label="Lädt"><div class="duo sk" style="border-radius:0"></div><div class="tx"><div><div class="sk" style="height:24px;width:70%"></div><div class="sk" style="height:16px;width:45%;margin-top:12px"></div></div></div></div><h2 class="h2">Alle Spiele</h2><div class="group">${'<div class="row game"><div class="g"><div class="sk" style="height:16px;width:55%"></div><div class="sk" style="height:12px;width:40%;margin-top:12px"></div></div><div class="sk" style="height:16px;width:80px"></div></div>'.repeat(4)}</div>`;
  else {
    h += hinweise();
    if (!L.length) h += `<div class="empty"><div class="gate">${tor(0)}</div><h2>${alle().length ? 'Nur noch Heimspiele' : 'Keine Spiele geplant'}</h2><p>${alle().length ? 'Heimspiele sind ausgeblendet.' : 'Sobald der neue Spielplan da ist, erscheinen die Spiele hier.'}</p></div>`;
    else {
      const best = L.filter(g => zustand(S, g, jetzt()) === 'bestaetigt').sort((a, b) => verkaufsstart(S, a) - verkaufsstart(S, b))[0], sch = L.filter(g => zustand(S, g, jetzt()) === 'geschaetzt' && !vorbei(g)).sort((a, b) => schaetzung(a) - schaetzung(b))[0], nx = best ?? sch;
      if (nx) { const t = best ? verkaufsstart(S, nx) : schaetzung(nx), [z, e] = rest(t); h += `<button class="next press" data-a="open" data-v="${nx.id}">${duo(nx)}<div class="tx"><div><h2>${esc(nx.gegner)}</h2><p class="sub" style="margin:0">${best ? `Ab ${datum(t)}, ${uhr(t)}` : `Verkauf etwa ab ${datum(t)}, geschätzt`}</p></div><div><div class="days">${z}</div><span>${e}</span></div></div></button>`; }
      h += `<h2 class="h2">Alle Spiele</h2><div class="group">${L.map(g => { const s = zustand(S, g, jetzt()); return `<button class="row game" data-a="open" data-v="${g.id}"><span class="g"><b>${esc(g.gegner)}</b><small>${spielZeile(g)}</small></span><span class="stat"><span>${glyph(s)}${NAME[s]}</span><small>${statusZeile(g, s)}</small></span></button>`; }).join('')}</div>`;
    }
    h += `<div class="group" style="margin-top:16px"><button class="row" role="switch" aria-checked="${S.heimZeigen}" data-a="heimZeigen"><span class="g">Heimspiele zeigen</span><span class="sw"></span></button></div>${S.heimZeigen ? '' : '<p class="note">Ausgeblendete Heimspiele schicken dir auch keine Mitteilungen. Pokalspiele bleiben sichtbar.</p>'}`;
  }
  morph(home, h);
}

/* ---------- Spielseite ---------- */
let von = null, letzteForm = '';
function rGame() {
  const g = finde(UI.spiel); if (!g) return; const s = zustand(S, g, jetzt()), st = verkaufsstart(S, g), t = g.termin, m = modus(S, g), e = wirksam(S, 'spiel', g), grob = st != null && t.ohneZeit?.includes(phaseVon(S, t));
  let h = `<button class="round" data-a="back" aria-label="Zurück">${I('<path d="M14.500 5 8 12l6.500 7"/>')}</button>${duo(g)}
  <div class="head"><h1>${esc(g.gegner)}</h1><p class="sub" style="margin:0">${g.ort === 'aus' ? 'Auswärts' : 'Heim'}${g.pokal ? ', Pokal' : ''} · ${datum(g.anstoss)}${g.genau ? ', ' + uhr(g.anstoss) : ' · genaue Zeit offen'}</p></div>
  <div class="count" id="count" role="timer" data-fest="${g.id}"></div><div class="group">`;
  const zeile = (wert, klein, tipp) => tipp ? `<button class="row" data-a="${tipp}"><span class="g">Verkaufstermin</span><span class="val">${wert}<small>${klein}</small></span>${chev}</button>` : `<div class="row"><span class="g">Verkaufstermin</span><span class="val" style="color:var(--ink)">${wert}<small>${klein}</small></span></div>`;
  h += s === 'geschaetzt' ? zeile('etwa ' + datum(schaetzung(g)), 'Geschätzt', 'why') : st != null ? zeile(`${datum(st)}${grob ? '' : ', ' + uhr(st)}`, grob ? 'Uhrzeit nicht genannt' : 'Bestätigt') : zeile(s === 'keinfrei' ? 'Kein freier Verkauf' : s === 'vergriffen' ? 'Vorbei' : s === 'unklar' ? 'Unklar' : 'Offen', { keinfrei: 'Nur Mitglieder und Dauerkarte', unklar: 'Quelle prüfen', vergriffen: 'Keine Karten mehr' }[s] ?? 'Noch nicht genannt');
  h += `<button class="row" data-a="gameNoti"><span class="g">Mitteilungen</span><span class="val">${!sichtbar(S, g) ? 'Aus' : { standard: 'Standard', eigene: 'Eigene', aus: 'Aus' }[m]}</span>${chev}</button>`;
  if (s === 'laeuft' && m !== 'aus' && e.start && e.dran && G.push === 'aktiv' && jetzt() - st < e.abstand * e.anzahl * MINUTE) {
    const noch = e.anzahl - 1 - Math.floor((jetzt() - st) / (e.abstand * MINUTE));
    if (G.gesehen[g.id]) h += '<div class="row"><span class="g">Dranbleiben<small>Beendet, es kommt nichts weiter</small></span></div>'; else if (noch > 0) h += `<div class="row"><span class="g">Dranbleiben<small>Alle ${e.abstand} Min., noch ${noch} Mal</small></span><button class="pill" data-a="erledigt">Erledigt</button></div>`;
  }
  h += `</div><div class="pad" style="padding-top:16px"><a class="btn${s === 'laeuft' ? '' : ' q'}" href="${SHOP}" target="_blank" rel="noopener">Zum Ticketshop</a></div>
  <div class="foot"><span>${geprueft()}</span><a href="${link(t?.quelle)}" target="_blank" rel="noopener">Quelle: hannover96.de</a></div>`;
  morph(gameV, h); zaehle();
}
const ziffern = t => [...t].map(c => `<span class="dg">${c}</span>`).join('');
function stelle(el, t) {
  if (el.children.length !== t.length) { el.innerHTML = ziffern(t); return; }
  [...t].forEach((c, i) => { const d = el.children[i]; if (d.textContent !== c) { d.textContent = c; if (!ruhe()) d.animate([{ transform: 'translateY(.16em)', opacity: .15 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: EASE }); } });
}
function zaehle() {
  const g = finde(UI.spiel), c = $('#count', gameV); if (!g || !c) return;
  const s = zustand(S, g, jetzt()), st = s === 'geschaetzt' ? schaetzung(g) : verkaufsstart(S, g), sek = Math.max(0, Math.ceil((st - jetzt()) / 1000)), d = Math.floor(sek / 86400), p = n => String(n).padStart(2, '0'), H = p(Math.floor(sek / 3600) % 24), M = p(Math.floor(sek / 60) % 60), X = p(sek % 60);
  const alt = s === 'geschaetzt' && vorbei(g), art = s === 'bestaetigt' ? (d ? 'tage' : 'uhr') : alt ? 'alt' : s, ph = s === 'bestaetigt' ? phaseVon(S, g.termin) : S.verkauf, grob = g.termin?.ohneZeit?.includes(ph), form = [g.id, art, ph, st, grob, g.termin?.unklar].join('|');
  if (form !== letzteForm || !c.firstChild) {
    letzteForm = form; const wort = (w, t) => `<div class="big w">${w}</div><p class="cap">${t}</p>`, zusatz = grob ? '. Uhrzeit nicht genannt, meist 10:00 Uhr' : '';
    c.innerHTML = { laeuft: () => wort('Läuft', `Seit ${datumLang(st)}${grob ? '' : ', ' + uhr(st)}`), unklar: () => wort('Unklar', `${UNKLAR[g.termin.unklar] ?? 'Die Meldung ist nicht eindeutig.'} Sobald es eindeutig ist, bekommst du Bescheid.`), vergriffen: () => `<div class="big w" style="font-size:min(15vw,64px)">Vergriffen</div><p class="cap">Der Verein meldet: Alle Karten sind weg.</p>`, keinfrei: () => wort('Keiner', 'Für dieses Spiel plant der Verein keinen freien Verkauf.'), offen: () => wort('Offen', 'Der Verein hat noch keinen Termin genannt.'), alt: () => wort('Offen', `Geschätzt war etwa ${datum(st)}. Der Verein hat noch keinen Termin genannt, der Verkauf kann jederzeit starten.`),
      geschaetzt: () => `<div class="big"><i>etwa</i><span id="D"></span><i id="Dn"></i></div><p class="cap">${PHASE[ph]}, geschätzt</p>`, tage: () => `<div class="big"><span id="D"></span><i id="Dn"></i></div><div class="hms"><span><span id="H"></span><em>Std.</em></span><span><span id="M"></span><em>Min.</em></span><span><span id="X"></span><em>Sek.</em></span></div><p class="cap">${PHASE[ph]}${zusatz}</p>`, uhr: () => `<div class="big t"><span id="A"></span></div><p class="cap">${PHASE[ph]}${zusatz}</p>` }[art]();
  }
  if (art === 'geschaetzt') { const [n, e] = rest(st); stelle($('#D'), String(n)); $('#Dn').textContent = e; }
  if (art === 'tage') { stelle($('#D'), String(d)); $('#Dn').textContent = d === 1 ? 'Tag' : 'Tage'; stelle($('#H'), H); stelle($('#M'), M); stelle($('#X'), X); }
  if (art === 'uhr') stelle($('#A'), `${H}:${M}:${X}`);
}
async function oeffne(id, el) {
  if (!finde(id)) return; const offen = UI.spiel; while (stapel.length) closeSheet(); if (offen === id) return rGame();
  UI.spiel = von = id; letzteForm = ''; gameV.innerHTML = ''; gameV.hidden = false; rGame(); gameV.scrollTop = 0; if (!offen) await aufgehen(el);
}
async function schliesse(zug) {
  if (gameV.hidden || !UI.spiel) return; UI.spiel = null; rHome();
  await zugehen([...home.querySelectorAll('[data-a=open]')].find(b => b.dataset.v === von), zug);
}

/* ---------- Regler, für alle drei Ebenen gleich ---------- */
const ort = l => ['alle', 'aus', 'heim'].includes(l) ? [l, null] : ['spiel', finde(l)];
const vorschauKarte = g => { const v = vorschau(S, g, jetzt()); return `<div class="pre"><p>${v.satz}</p>${v.liste.length ? `<ul>${v.liste.map(x => `<li><span>${x.text}</span><span>${datum(x.zeit)}, ${uhr(x.zeit)}</span></li>`).join('')}</ul>` : ''}${v.zusatz ? `<p class="and">${v.zusatz}</p>` : ''}</div>`; };
function regler(l) {
  const [eb, g] = ort(l), e = wirksam(S, eb, g), ab = abweichungen(S, eb, g), ist = k => ab.includes(k);
  const mk = k => ist(k) ? '<span class="mark" role="img" aria-label="Geändert"></span>' : '', un = k => ist(k) ? `<button class="undo" data-a="undo" data-l="${l}" data-v="${k}" aria-label="Zurücksetzen">${zurueck}</button>` : '';
  const sw = (k, t) => `<div class="ctl"><button class="main" role="switch" aria-checked="${e[k]}" data-a="flip" data-l="${l}" data-v="${k}"><span class="g">${mk(k)}${t}</span><span class="sw"></span></button>${un(k)}</div>`;
  const st = (k, t, u) => `<div class="ctl"><span class="g">${mk(k)}${t}</span>${un(k)}<span class="step"><button data-a="step" data-l="${l}" data-v="${k}" data-d="-1" aria-label="${t} weniger">${minus}</button><output>${e[k]} ${u}</output><button data-a="step" data-l="${l}" data-v="${k}" data-d="1" aria-label="${t} mehr">${plus}</button></span></div>`;
  return `<h2 class="h2">Erinnerungen vorher</h2><div class="group">${[...e.erin].sort((a, b) => b - a).map(m => `<div class="ctl"><span class="g">${dauer(m)} vorher</span><button class="undo" data-a="del" data-l="${l}" data-v="${m}" aria-label="${dauer(m)} entfernen">${kreuz}</button></div>`).join('')}
  <div class="ctl"><button class="main" data-a="add" data-l="${l}">${plus}<span class="g">${mk('erin')}Zeit hinzufügen</span></button>${un('erin')}</div></div>
  <h2 class="h2">Zum Verkaufsstart</h2><div class="group">${sw('start', 'Verkauf läuft jetzt')}${sw('frei', 'Freier Verkauf startet')}${e.start ? sw('dran', 'Dranbleiben') + (e.dran ? st('abstand', 'Abstand', 'Min.') + st('anzahl', 'Höchstens', 'Mal') : '') : ''}</div>
  <p class="note">Dranbleiben meldet sich zum Start wiederholt, bis du die Mitteilung antippst oder in der App auf Erledigt tippst.</p>
  <h2 class="h2">Neuigkeiten</h2><div class="group">${sw('neu', 'Neuer Termin bestätigt')}${sw('anders', 'Termin geändert oder abgesagt')}${sw('term', 'Spiel genau terminiert')}${sw('schaetz', 'Neue Schätzung')}</div>`;
}

/* ---------- Mitteilungen ---------- */
const STUFEN = [['entspannt', 'Entspannt', '1 Tag vorher und zum Start'], ['normal', 'Normal', 'Dazu 1 Stunde vorher'], ['alles', 'Nichts verpassen', '4 Erinnerungen, dann bis zur Bestätigung'], ['eigene', 'Eigene', 'Von dir angepasst']];
const radio = (an, a, v, t, s) => `<button class="row" role="radio" aria-checked="${an}" data-a="${a}" data-v="${v}"><span class="g">${t}${s ? `<small>${s}</small>` : ''}</span><span class="radio">${haken}</span></button>`;
function pushZeile() {
  const [t, s, b, a] = { pruefen: ['Wird geprüft', 'Einen Moment'], unmoeglich: ['Hier nicht möglich', istIOS ? 'Füge Einlass zuerst zum Home-Bildschirm hinzu und öffne es dort' : 'Dieser Browser kann keine Mitteilungen'], aus: ['Aus auf diesem Gerät', 'Du bekommst gerade nichts', 'Einschalten', 'einschalten'], verboten: ['Vom iPhone blockiert', 'Erlaube sie unter Einstellungen, Mitteilungen, Einlass'], weg: ['Verbindung beendet', 'Schalte sie einmal neu ein', 'Einschalten', 'einschalten'], aktiv: ['Aktiv auf diesem Gerät', { unterwegs: 'Testmitteilung ist unterwegs', da: 'Testmitteilung ist angekommen', still: 'Nichts angekommen? Prüfe Fokus und Einstellungen, Mitteilungen, Einlass', fehler: 'Test hat nicht geklappt. Versuch es gleich noch einmal' }[G.test] ?? (G.letzte ? `Zuletzt gesendet ${wann(G.letzte)}` : 'Noch nichts gesendet'), 'Testen', 'test'] }[G.push];
  return `<div class="group" style="margin-top:20px"><div class="row" aria-live="polite"><span class="g">${t}<small>${s}</small></span>${b ? `<button class="pill" data-a="${a}">${b}</button>` : ''}</div></div>${G.ungesichert && G.offline ? '<p class="note">Deine letzte Änderung ist auf diesem Gerät gespeichert und gilt, sobald du wieder Netz hast.</p>' : ''}`;
}
function rNoti() {
  const l = UI.ebene;
  let h = `<header class="pad"><h1 class="title">Mitteilungen</h1></header>${pushZeile()}
  <h2 class="h2">Wie oft?</h2><div class="group" role="radiogroup" aria-label="Wie oft?">${STUFEN.map(([k, t, s]) => radio(S.preset === k, 'preset', k, t, s)).join('')}</div><div class="pre"><p>${vorschauEbene(S, 'alle')}</p></div>
  <h2 class="h2">Welcher Verkauf zählt für dich?</h2><div class="group" role="radiogroup" aria-label="Welcher Verkauf zählt für dich?">${radio(S.verkauf === 'mit', 'verkauf', 'mit', 'Mitglied')}${radio(S.verkauf === 'dk', 'verkauf', 'dk', 'Dauerkarte, kein Mitglied')}${radio(S.verkauf === 'frei', 'verkauf', 'frei', 'Freier Verkauf')}</div>
  <div class="group more" style="margin-top:32px"><button class="row" data-a="mehr" aria-expanded="${UI.mehr}"><span class="g">Anpassen<small>Zeiten, Ruhezeit, Heim und Auswärts</small></span>${chev}</button></div>`;
  if (UI.mehr) {
    h += `<div style="height:16px"></div><div class="seg" role="radiogroup" aria-label="Ebene">${[['alle', 'Allgemein'], ['aus', 'Auswärts'], ['heim', 'Heim']].map(([k, t]) => `<button role="radio" aria-checked="${l === k}" data-a="ebene" data-v="${k}">${abweichungen(S, k).length ? '<span class="mark" role="img" aria-label="Geändert"></span>' : ''}${t}</button>`).join('')}</div>`;
    if (l !== 'alle') h += `<p class="note">Übernimmt alles aus Allgemein. Ein Punkt markiert, was du hier geändert hast.${l === 'heim' && !S.heimZeigen ? ' Heimspiele sind gerade ausgeblendet und melden sich nicht.' : ''}</p><div class="pre"><p>${vorschauEbene(S, l)}</p></div>`;
    h += regler(l);
    if (l === 'alle') h += `<h2 class="h2">Ruhezeit</h2><div class="group"><div class="ctl"><button class="main" role="switch" aria-checked="${S.ruhe.an}" data-a="ruhe" data-v="an"><span class="g">Nicht stören</span><span class="sw"></span></button></div>${S.ruhe.an ? `<div class="ctl"><label class="g" for="von">Von</label><input class="time" type="time" id="von" value="${S.ruhe.von}"></div><div class="ctl"><label class="g" for="bis">Bis</label><input class="time" type="time" id="bis" value="${S.ruhe.bis}"></div><div class="ctl"><button class="main" role="switch" aria-checked="${S.ruhe.ausnahme}" data-a="ruhe" data-v="ausnahme"><span class="g">Verkaufsstart trotzdem melden</span><span class="sw"></span></button></div>` : ''}</div><p class="note">Gilt für alle Spiele. Was in die Ruhezeit fällt, kommt danach, Erinnerungen aber nie erst nach dem Verkaufsstart.</p>`;
  }
  morph(noti, h);
}
function gameNoti() {
  const id = UI.spiel;
  sheet('Mitteilungen', () => {
    const g = finde(id); if (!g) return ''; const m = modus(S, g);
    return `<div class="seg" role="radiogroup" aria-label="Mitteilungen">${[['standard', 'Standard'], ['eigene', 'Eigene'], ['aus', 'Aus']].map(([k, t]) => `<button role="radio" aria-checked="${m === k}" data-a="modus" data-l="${id}" data-v="${k}">${t}</button>`).join('')}</div>${m === 'standard' ? `<p class="note">Wie bei allen ${g.ort === 'aus' ? 'Auswärtsspielen' : 'Heimspielen'}.</p>` : m === 'eigene' ? '<p class="note">Nur für dieses Spiel. Ein Punkt markiert, was vom Standard abweicht.</p>' : ''}${vorschauKarte(g)}${m === 'eigene' ? regler(id) : ''}`;
  });
}
let radWert;
function zeitWaehlen(l) {
  const E = [['Minuten', 1, 59], ['Stunden', 60, 48], ['Tage', 1440, 30]];
  const o = sheet('Zeit hinzufügen', () => `<div class="wheels"><div class="wheel" id="wn" tabindex="0" aria-label="Anzahl">${[...Array(59)].map((_, i) => `<div>${i + 1}</div>`).join('')}</div><div class="wheel" id="wu" tabindex="0" aria-label="Einheit">${E.map(x => `<div>${x[0]}</div>`).join('')}</div></div><div class="pad"><button class="btn" data-a="addOk" data-l="${l}">Hinzufügen</button></div>`);
  const n = $('#wn', o.b), u = $('#wu', o.b); n.scrollTop = 40; u.scrollTop = 40;
  radWert = () => { const [, f, max] = E[Math.min(2, Math.max(0, Math.round(u.scrollTop / 40)))]; return Math.min(Math.round(n.scrollTop / 40) + 1, max) * f; };
}

/* ---------- Bedienung ---------- */
const zeichne = () => { rHome(); rNoti(); if (UI.spiel) { if (finde(UI.spiel)) rGame(); else schliesse(); } stapel.forEach(s => s.zeichne()); };
const NUR = { // verändern nichts an den Einstellungen
  tab(v) { home.hidden = v !== 'home'; noti.hidden = v !== 'noti'; document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === v)); const el = v === 'home' ? home : noti; go(el, [{ opacity: 0 }, { opacity: 1 }], 180).then(() => sauber(el)); },
  open: (v, b) => oeffne(v, b), back: () => schliesse(), close: () => closeSheet(), neu: () => lade(), einschalten, test: teste, erledigt: () => gesehen(UI.spiel), gameNoti, add: (v, b) => zeitWaehlen(b.dataset.l),
  mehr() { UI.mehr = !UI.mehr; rNoti(); }, ebene(v) { UI.ebene = v; rNoti(); },
  why() { const g = finde(UI.spiel); sheet('So wurde geschätzt', () => `<div class="pre" style="margin-top:0"><p>${esc(g.schaetzung?.satz ?? '')}</p></div><p class="note">Sobald der Verein den echten Termin nennt, ersetzt er die Schätzung.</p>`); },
};
const AENDERN = {
  heimZeigen() { S.heimZeigen = !S.heimZeigen; }, verkauf(v) { S.verkauf = v; }, preset(v) { if (v === 'eigene' && S.preset !== 'eigene') { S.eigene = structuredClone(wirksam(S, 'alle')); UI.mehr = true; } S.preset = v; },
  ruhe(v) { S.ruhe[v] = !S.ruhe[v]; }, modus(v, b) { (S.spiele[b.dataset.l] ??= { modus: v, o: {} }).modus = v; },
  flip(v, b) { const o = ort(b.dataset.l); setze(S, ...o, v, !wirksam(S, ...o)[v]); }, undo(v, b) { zuruecksetzen(S, ...ort(b.dataset.l), v); },
  step(v, b) { const o = ort(b.dataset.l), k = v === 'abstand' ? [1, 2, 3, 5, 10, 15, 20, 30] : [2, 3, 4, 5, 6, 8, 10, 12, 15, 20], i = k.indexOf(wirksam(S, ...o)[v]) + Number(b.dataset.d); setze(S, ...o, v, k[Math.max(0, Math.min(k.length - 1, i))]); },
  del(v, b) { const o = ort(b.dataset.l); setze(S, ...o, 'erin', wirksam(S, ...o).erin.filter(m => m !== Number(v))); },
  addOk(v, b) { const o = ort(b.dataset.l); setze(S, ...o, 'erin', [...new Set([...wirksam(S, ...o).erin, radWert()])].sort((x, y) => y - x)); closeSheet(); },
};
$('#app').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; if (NUR[a]) NUR[a](b.dataset.v, b); else if (AENDERN[a]) { AENDERN[a](b.dataset.v, b); einstellungGeaendert(); zeichne(); } });
$('#app').addEventListener('change', e => { if ((e.target.id === 'von' || e.target.id === 'bis') && /^\d\d:\d\d/.test(e.target.value)) { S.ruhe[e.target.id] = e.target.value.slice(0, 5); einstellungGeaendert(); zeichne(); } });
addEventListener('keydown', e => { if (e.key === 'Escape') stapel.length ? closeSheet() : UI.spiel && schliesse(); });
randwischen(schliesse);

beiAenderung(zeichne);
let zuletzt = '';
setInterval(() => { // Kippt ein Spiel auf „Läuft“, zieht die ganze Ansicht nach
  const s = alle().map(g => zustand(S, g, jetzt())).join() + Math.floor(jetzt() / MINUTE); if (s !== zuletzt) { zuletzt = s; zeichne(); } if (UI.spiel) zaehle();
}, 250);
rHome(); rNoti();
const wunsch = new URLSearchParams(location.search).get('spiel'); if (wunsch) history.replaceState(null, '', '/');
starte(id => oeffne(id)).then(function warte() { if (wunsch) oeffne(wunsch); if (!alle().length && !G.offline && !G.stand?.pruefung) { const t = setInterval(async () => { await lade(); if (alle().length || G.stand?.pruefung) clearInterval(t); }, 4000); } });
