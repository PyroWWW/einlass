// Schätzung aus früheren Verkaufsstarts. Jede Schätzung liefert den Satz mit, der sie erklärt.
import { berlin, teile, tagNummer, wochentag } from '../public/gemeinsam/zeit.js';
import { rufnamen } from './lesen.js';
import { LISTE } from './historie.js';

const tag = s => s && Date.parse(s + 'T00:00Z') / 864e5;
const BEKANNT = LISTE.map(([name, ort, spiel, mit, frei, dk]) => ({ name, ort, spiel: tag(spiel), mit: tag(mit), frei: tag(frei), dk: tag(dk) }));
const mitte = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return Math.round((s[(n - 1) >> 1] + s[n >> 1]) / 2); };
const wt = t => new Date(t * 864e5).getUTCDay();

export function schaetze(g, alleSpiele, jetzt) {
  const m = new Map(BEKANNT.filter(b => b.ort === g.ort).map(b => [b.spiel, b]));
  for (const x of alleSpiele) if (x.ort === g.ort && !x.pokal && x.id !== g.id && x.termin?.mit != null) {
    const n = v => v == null ? null : tagNummer(v);
    m.set(n(x.anstoss), { name: rufnamen(x.gegner)[0], ort: x.ort, spiel: n(x.anstoss), mit: n(x.termin.mit), frei: n(x.termin.frei), dk: n(x.termin.dk) });
  }
  const ziel = tagNummer(g.anstoss), s = [...m.values()].filter(b => b.spiel < ziel).sort((a, b) => a.spiel - b.spiel).slice(-6);
  if (s.length < 3) return null;
  const tage = s.map(b => b.spiel - b.mit), mittel = mitte(tage), erlaubt = [...new Set(s.map(b => wt(b.mit)))].sort((a, b) => (a || 7) - (b || 7));
  let t = ziel - mittel; for (const d of [0, -1, 1, -2, 2, -3, 3]) if (erlaubt.includes(wt(ziel - mittel + d))) { t = ziel - mittel + d; break; }
  const a = teile(g.anstoss), um10 = n => berlin(a.j, a.m, a.t - (ziel - n), 10);
  const abstand = f => { const v = s.map(f).filter(x => x != null && x >= 0); return v.length ? mitte(v) : 2; };
  const mit = um10(t), min = Math.min(...tage), max = Math.max(...tage), wtage = erlaubt.map(w => wochentag(w).toLowerCase() + 's');
  return {
    mit, dk: um10(t + abstand(b => b.dk != null ? b.dk - b.mit : g.ort === 'aus' ? 0 : b.frei != null ? b.frei - b.mit : null)), frei: um10(t + abstand(b => b.frei != null ? b.frei - b.mit : null)),
    verstrichen: mit < jetzt,
    satz: `Berechnet aus den letzten ${s.length} ${g.ort === 'aus' ? 'Auswärtsspielen' : 'Heimspielen'} mit bekanntem Termin (${s.map(b => b.name).join(', ')}): Der Verkauf begann ${min === max ? min : `${min} bis ${max}`} Tage vorher, im Mittel ${mittel}, ${wtage.length === 1 ? 'immer ' + wtage[0] : wtage.slice(0, -1).join(', ') + ' oder ' + wtage.at(-1)}.`,
  };
}
