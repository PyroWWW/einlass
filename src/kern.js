// Herzstück des Servers: prüfen, merken, planen, senden. Kennt weder Cloudflare noch die echte Uhr und ist deshalb voll testbar.
import { teile, tagNummer, TAG, MINUTE } from '../public/gemeinsam/zeit.js';
import { pruefe as pruefeEinst, plan } from '../public/gemeinsam/regeln.js';
import { VEREIN, istTicketMeldung, leseArtikel, leseLinks, leseRss, uebernehmen } from './lesen.js';
import { schaetze } from './schaetzen.js';
import { startTermin } from './historie.js';
import { pruefeAbo, sende, vapidSchluessel } from './push.js';
import { EREIGNIS_FRIST, lage, nachrichten, okSchluessel } from './nachrichten.js';

const WIR = 55, OLDB = 'https://api.openligadb.de/getmatchdata/', STUNDE = 60 * MINUTE;
const KOPF = { 'user-agent': 'EinlassBot/1.0 (private Erinnerungs-App, wenige Abrufe am Tag)', 'accept-language': 'de' };
const MAX_GERAETE = 200, MAX_PUSH = 40, MAX_ARTIKEL = 8;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export class Kern {
  constructor({ sql, fetch, jetzt, pause = 1000 }) {
    Object.assign(this, { sql, fetch, jetzt, pause, sendeKette: Promise.resolve(), tickKette: Promise.resolve(), nochmalAb: 0 });
    sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS geraete (id TEXT PRIMARY KEY, einst TEXT NOT NULL, endpoint TEXT, abo TEXT, status TEXT NOT NULL, seit INTEGER NOT NULL, aktiv INTEGER NOT NULL, letzte INTEGER, test INTEGER);
      CREATE TABLE IF NOT EXISTS gesendet (geraet TEXT NOT NULL, schluessel TEXT NOT NULL, um INTEGER NOT NULL, offen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (geraet, schluessel)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS ereignisse (id INTEGER PRIMARY KEY AUTOINCREMENT, art TEXT NOT NULL, spiel TEXT NOT NULL, alt TEXT, um INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS artikel (url TEXT PRIMARY KEY, titel TEXT NOT NULL, um INTEGER NOT NULL, erst INTEGER NOT NULL, status TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS wappen (id TEXT PRIMARY KEY, typ TEXT, daten BLOB, um INTEGER NOT NULL);`);
  }
  q(s, ...p) { return this.sql.exec(s, ...p).toArray(); }
  lies(k, sonst = null) { const r = this.q('SELECT v FROM kv WHERE k = ?', k)[0]; return r ? JSON.parse(r.v) : sonst; }
  merke(k, v) { this.q('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  spiele() { const n = this.jetzt(); return this.lies('spiele', []).filter(s => s.anstoss > n - 2 * STUNDE); }
  nacheinander(kette, f) { const r = this[kette].then(f); this[kette] = r.catch(() => {}); return r; }

  /* ---------- Takt ---------- */
  /** Erledigt genau eine Aufgabe, damit jeder Aufruf unter der Gratis-Grenze von 50 Abrufen bleibt. */
  tick() {
    return this.nacheinander('tickKette', async () => {
      if (await this.versende()) return;
      if (this.jetzt() >= this.lies('naechste', 0)) return this.pruefe();
      if (this.jetzt() >= (this.lies('wappenAb') ?? Infinity)) await this.holeWappen(this.jetzt());
    });
  }
  /** Wann der Kern das nächste Mal geweckt werden will */
  naechster() {
    const n = this.jetzt(), sp = this.spiele(), ev = this.ereignisse(); let t = Math.min(this.lies('naechste', 0), this.lies('wappenAb') ?? Infinity);
    for (const d of this.geraete()) { const l = lage(d, sp, ev, n); t = Math.min(t, l.faellig.length ? Math.max(n, this.nochmalAb) : l.naechste); }
    return t;
  }

  /* ---------- Prüfen ---------- */
  async hole(url) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
    try { const r = await this.fetch(url, { headers: KOPF, signal: c.signal }); if (!r.ok) throw Object.assign(new Error(`${new URL(url).host} antwortet mit ${r.status}`), { status: r.status }); return await r.text(); } finally { clearTimeout(t); }
  }
  async pruefe() {
    const n = this.jetzt(), h = teile(n).h, nacht = h >= 22 || h < 7, p = this.lies('pruefung', { ok: null, fehler: null, anzahl: 0, seit: null });
    this.merke('naechste', n + (nacht ? 2 : 1) * STUNDE); // zuerst merken: Auch nach einem Absturz wird nicht gedrängelt
    if (n - this.lies('planUm', 0) > 11.5 * STUNDE) { try { await this.holePlan(); this.merke('planUm', n); this.merke('planFehler', null); } catch (e) { this.merke('planFehler', String(e.message)); } }
    try { await this.holeMeldungen(n); Object.assign(p, { ok: n, fehler: null, anzahl: 0, seit: null }); }
    catch (e) {
      Object.assign(p, { fehler: String(e.message).slice(0, 200), anzahl: p.anzahl + 1, seit: p.seit ?? n });
      if (p.anzahl === 1 && ![401, 403, 429].includes(e.status)) this.merke('naechste', n + 15 * MINUTE);
    }
    this.merke('pruefung', { ...p, versuch: n });
    this.schaetzeAlle();
    if (!this.lies('eingerichtet') && this.spiele().length && p.ok) { this.q('DELETE FROM ereignisse'); this.merke('eingerichtet', true); }
    this.merke('wappenAb', n + 5000); this.aufraeumen(n);
  }
  async holePlan() {
    const x = teile(this.jetzt()), saison = x.m >= 6 ? x.j : x.j - 1, wir = m => m.team1.teamId === WIR || m.team2.teamId === WIR, neu = [], hier = this.lies('liga', 'bl2');
    for (const liga of new Set([hier, 'bl2', 'bl1', 'bl3'])) {
      const alle = JSON.parse(await this.hole(OLDB + liga + '/' + saison)); if (!Array.isArray(alle)) throw new Error('Spielplan nicht lesbar'); if (!alle.some(wir)) continue;
      this.merke('liga', liga); const letzte = Math.max(34, ...alle.map(m => m.group.groupOrderID)) - 1;
      for (const m of alle.filter(wir)) {
        const tag = alle.filter(o => o.group.groupOrderID === m.group.groupOrderID);
        // Noch nicht angesetzte Spieltage stehen überall zur selben Zeit. Die letzten zwei finden immer gleichzeitig statt.
        neu.push(this.ausOldb(m, m.group.groupOrderID >= letzte || tag.some(o => o.matchDateTimeUTC !== m.matchDateTimeUTC), false));
      }
      break;
    }
    try { for (const m of JSON.parse(await this.hole(OLDB + 'dfb/' + saison)).filter(wir)) neu.push(this.ausOldb(m, true, true)); } catch { for (const s of this.spiele()) if (s.pokal) neu.push(s); }
    if (!neu.some(s => !s.pokal)) return; // neuer Spielplan noch nicht da: alten Stand behalten
    const alt = new Map(this.lies('spiele', []).map(s => [s.id, s])), n = this.jetzt();
    const spiele = neu.filter(s => s.anstoss > n - 200 * TAG).sort((a, b) => a.anstoss - b.anstoss).map(s => {
      const a = alt.get(s.id), d = teile(s.anstoss); if (a && s.anstoss > n && (a.anstoss !== s.anstoss || a.genau !== s.genau)) this.melde('spiel', s.id, { anstoss: a.anstoss, genau: a.genau });
      return { ...s, termin: a ? a.termin : startTermin(s.ort, `${d.j}-${String(d.m).padStart(2, '0')}-${String(d.t).padStart(2, '0')}`), schaetzung: a?.schaetzung ?? null };
    });
    this.merke('spiele', spiele);
  }
  ausOldb(m, genau, pokal) {
    const heim = m.team1.teamId === WIR, g = heim ? m.team2 : m.team1, anstoss = Date.parse(m.matchDateTimeUTC); if (!anstoss) throw new Error('Spielplan ohne Uhrzeit');
    if (g.teamIconUrl) this.wappenAdr = { ...this.wappenAdr, [WIR]: (heim ? m.team1 : m.team2).teamIconUrl, [g.teamId]: g.teamIconUrl };
    return { id: String(m.matchID), gegner: String(g.teamName).slice(0, 60), kurz: String(g.shortName || g.teamName).slice(0, 30), gegnerId: g.teamId, ort: heim ? 'heim' : 'aus', anstoss, genau, pokal };
  }
  async holeMeldungen(n) {
    const seiten = [['startseite', leseLinks]]; if (n - this.lies('rssUm', 0) > 2.5 * STUNDE) seiten.push(['rss', leseRss]); if (n - this.lies('vvkUm', 0) > 5.5 * STUNDE) seiten.push(['tickets/vorverkaufsstarts', leseLinks]);
    const gefunden = new Map(); let gut = 0, fehler;
    for (const [pfad, lese] of seiten) {
      try {
        const L = lese(await this.hole(`${VEREIN}/${pfad}`)); if (!L.length && pfad === 'startseite') throw new Error('Auf der Startseite des Vereins wurden keine Meldungen gefunden');
        for (const x of L) if (istTicketMeldung(x.titel)) gefunden.set(x.url, x.titel);
        if (pfad === 'rss') this.merke('rssUm', n); if (pfad.startsWith('t')) this.merke('vvkUm', n); else gut++;
      } catch (e) { fehler ??= e; if ([401, 403, 429].includes(e.status)) break; } // Wer Nein sagt, wird nicht weiter gefragt
      await this.warte();
    }
    if (!gut) throw fehler;
    const bekannt = new Map(this.q('SELECT * FROM artikel').map(a => [a.url, a])), jetzt = [];
    for (const [url, titel] of [...gefunden].reverse()) if (!bekannt.has(url)) jetzt.push([url, titel]);
    for (const a of bekannt.values()) if (a.status === 'fehler' && n - a.um > 3 * STUNDE && n - a.erst < 14 * TAG) jetzt.push([a.url, a.titel]);
    for (const g of this.spiele()) { // Der Verein bearbeitet Meldungen nachträglich, deshalb bekannte Quellen erneut lesen
      const t = g.termin; if (!t?.quelle || jetzt.some(x => x[0] === t.quelle)) continue;
      const nah = t.unklar || [t.mit, t.dk, t.frei].some(x => x != null && x > n - TAG && x < n + 2 * TAG), vorbei = [t.mit, t.dk, t.frei].every(x => x == null || x < n - TAG) && !t.unklar;
      if (n - (bekannt.get(t.quelle)?.um ?? 0) > (nah ? 0.9 : vorbei ? 23 : 5.5) * STUNDE) jetzt.push([t.quelle, bekannt.get(t.quelle)?.titel ?? '']);
    }
    for (const [url, titel] of jetzt.slice(0, MAX_ARTIKEL)) {
      let status = 'ok', name = titel;
      try { const r = leseArtikel(await this.hole(url), this.spiele()); name = r.titel || titel; if (r.zweifel) status = 'zweifel'; for (const [id, t] of Object.entries(r.spiele)) this.trageEin(id, { ...t, quelle: url }); }
      catch (e) { status = e.status === 404 || e.status === 410 ? 'weg' : 'fehler'; }
      this.q('INSERT INTO artikel (url, titel, um, erst, status) VALUES (?, ?, ?, ?, ?) ON CONFLICT (url) DO UPDATE SET titel = excluded.titel, um = excluded.um, status = excluded.status', url, name.slice(0, 200), n, n, status);
      await this.warte();
    }
  }
  warte() { return this.pause ? new Promise(r => setTimeout(r, this.pause)) : null; }
  trageEin(id, neu) {
    const alle = this.lies('spiele', []), g = alle.find(s => s.id === id); if (!g) return;
    const alt = g.termin ?? null, { termin } = uebernehmen(alt, neu), wert = t => JSON.stringify(t && [t.mit ?? null, t.dk ?? null, t.frei ?? null, t.unklar ?? null, !!t.vergriffen, !!t.keinFrei]);
    g.termin = termin; this.merke('spiele', alle); if (wert(alt) !== wert(termin)) this.melde('termin', id, alt);
  }
  schaetzeAlle() {
    const n = this.jetzt(), alle = this.lies('spiele', []);
    for (const g of alle) if (g.anstoss > n && !g.termin && !g.pokal) {
      const s = schaetze(g, alle, n); if (g.schaetzung && s && tagNummer(g.schaetzung.mit) !== tagNummer(s.mit)) this.melde('schaetz', g.id, g.schaetzung.mit); g.schaetzung = s;
    }
    this.merke('spiele', alle);
  }
  async holeWappen(n) {
    const adr = { ...this.lies('wappen', {}), ...this.wappenAdr }; if (this.wappenAdr) { this.merke('wappen', adr); this.wappenAdr = null; }
    const da = new Map(this.q('SELECT id, typ, um FROM wappen').map(w => [w.id, w])), kommend = [WIR, ...this.spiele().map(s => s.gegnerId)].map(String);
    const fehlt = [...new Set(kommend)].filter(id => /^https:\/\//.test(adr[id] ?? '') && !da.get(id)?.typ && n - (da.get(id)?.um ?? 0) > 20 * MINUTE);
    this.merke('wappenAb', fehlt.length > 3 ? n + 20000 : null);
    for (const id of fehlt.slice(0, 3)) {
      let typ = null, daten = null;
      try { const r = await this.fetch(adr[id], { headers: KOPF }), t = (r.headers.get('content-type') ?? '').split(';')[0]; if (r.ok && /^image\/(svg\+xml|png|webp|jpeg)$/.test(t)) { const b = new Uint8Array(await r.arrayBuffer()); if (b.length < 1.5e6) { typ = t; daten = b; } } } catch { /* nächstes Mal */ }
      this.q('INSERT INTO wappen (id, typ, daten, um) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET typ = excluded.typ, daten = excluded.daten, um = excluded.um', id, typ, daten, n); await this.warte();
    }
  }
  aufraeumen(n) {
    this.q('DELETE FROM ereignisse WHERE um < ?', n - 3 * TAG); this.q('DELETE FROM gesendet WHERE um < ?', n - 90 * TAG); this.q('DELETE FROM artikel WHERE um < ?', n - 120 * TAG);
    for (const d of this.q("SELECT id FROM geraete WHERE status <> 'aktiv' AND aktiv < ?", n - 90 * TAG)) this.loesche(d.id);
  }

  /* ---------- Senden ---------- */
  melde(art, spiel, alt) { this.q('INSERT INTO ereignisse (art, spiel, alt, um) VALUES (?, ?, ?, ?)', art, spiel, JSON.stringify(alt ?? null), this.jetzt()); }
  ereignisse() { return this.lies('eingerichtet') ? this.q('SELECT * FROM ereignisse WHERE um > ? ORDER BY id', this.jetzt() - EREIGNIS_FRIST).map(e => ({ ...e, alt: JSON.parse(e.alt) })) : []; }
  geraete(id) {
    const L = id ? this.q("SELECT * FROM geraete WHERE status = 'aktiv' AND id = ?", id) : this.q("SELECT * FROM geraete WHERE status = 'aktiv'");
    return L.map(d => ({ ...d, S: JSON.parse(d.einst), abo: JSON.parse(d.abo), gesendet: new Set(this.q('SELECT schluessel FROM gesendet WHERE geraet = ?', d.id).map(x => x.schluessel)) }));
  }
  hake(id, schluessel, offen = 0) { for (const s of schluessel) this.q('INSERT INTO gesendet (geraet, schluessel, um, offen) VALUES (?, ?, ?, ?) ON CONFLICT (geraet, schluessel) DO UPDATE SET offen = excluded.offen', id, s, this.jetzt(), offen); }
  /** Schickt alles Fällige. Liefert, ob etwas zu tun war. */
  versende(nur) {
    return this.nacheinander('sendeKette', async () => {
      const n = this.jetzt(); if (n < this.nochmalAb && !nur) return false;
      this.q('DELETE FROM gesendet WHERE offen = 1'); // Rest eines Absturzes: Zustellung ungewiss, gleiche Kennung ersetzt eine doppelte Anzeige
      const sp = this.spiele(), ev = this.ereignisse(), auftraege = [];
      for (const d of this.geraete(nur)) {
        const { faellig, stumm } = lage(d, sp, ev, n); if (stumm.length) this.hake(d.id, stumm);
        for (const m of nachrichten(d.S, faellig, n)) if (auftraege.length < MAX_PUSH) auftraege.push([d, m]);
      }
      if (!auftraege.length) return false;
      for (const [d, m] of auftraege) this.hake(d.id, m.schluessel, 1);
      let i = 0; const arbeiter = async () => {
        while (i < auftraege.length) {
          const [d, m] = auftraege[i++], status = await this.schicke(d, m.inhalt, m.ttl);
          if (status === 'spaeter') { for (const s of m.schluessel) this.q('DELETE FROM gesendet WHERE geraet = ? AND schluessel = ?', d.id, s); this.nochmalAb = this.jetzt() + MINUTE; } else this.hake(d.id, m.schluessel);
        }
      };
      await Promise.all(Array.from({ length: 6 }, arbeiter)); return true;
    });
  }
  async schicke(d, inhalt, ttl) {
    const { status } = await sende(d.abo, inhalt, { schluessel: await this.schluessel(), absender: this.lies('absender', VEREIN), fetch: this.fetch, jetzt: this.jetzt(), ttl });
    if (status === 'ok') this.q('UPDATE geraete SET letzte = ? WHERE id = ?', this.jetzt(), d.id); else if (status === 'weg') this.q("UPDATE geraete SET status = 'weg' WHERE id = ?", d.id);
    return status;
  }
  async schluessel() {
    if (this.lies('vapid')) return this.lies('vapid');
    const s = await vapidSchluessel(); if (!this.lies('vapid')) this.merke('vapid', s); return this.lies('vapid');
  }
  loesche(id) { this.q('DELETE FROM geraete WHERE id = ?', id); this.q('DELETE FROM gesendet WHERE geraet = ?', id); }

  /* ---------- Schnittstelle für die App ---------- */
  async anfrage(r) {
    const u = new URL(r.url), w = u.pathname.match(/^\/wappen\/(\d{1,6})$/);
    if (w && r.method === 'GET') return this.wappen(w[1]);
    if (u.pathname === '/api/stand' && r.method === 'GET') return json(await this.stand());
    const weg = { '/api/geraet': ['GET', 'PUT', 'DELETE'], '/api/test': ['POST'], '/api/gesehen': ['POST'] }[u.pathname]; if (!weg) return json({ fehler: 'Unbekannt' }, 404); if (!weg.includes(r.method)) return json({ fehler: 'Nicht erlaubt' }, 405);
    const token = r.headers.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1]; if (!token) return json({ fehler: 'Gerät unbekannt' }, 401);
    const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))].map(b => b.toString(16).padStart(2, '0')).join(''), hier = () => this.q('SELECT * FROM geraete WHERE id = ?', id)[0];
    let b = null;
    if (r.method === 'PUT' || r.method === 'POST') { const t = await r.text(); if (t.length > 32768) return json({ fehler: 'Zu groß' }, 413); try { b = t ? JSON.parse(t) : {}; } catch { b = null; } if (!b || typeof b !== 'object') return json({ fehler: 'Nicht lesbar' }, 400); }
    if (r.method === 'PUT') return this.speichere(id, b, u.origin);
    const d = hier(); if (!d) return json({ fehler: 'Gerät nicht angemeldet' }, 404);
    if (r.method === 'DELETE') { this.loesche(id); return json({ ok: true }); }
    if (u.pathname === '/api/gesehen') {
      const ids = Array.isArray(b.spiele) ? b.spiele.slice(0, 20).map(String) : [], S = JSON.parse(d.einst);
      for (const g of this.spiele()) if (ids.includes(g.id)) for (const s of new Set(plan(S, g).map(x => x.start))) if (s <= this.jetzt()) this.hake(id, [okSchluessel(g.id, s)]);
      return json(this.geraetStand(id));
    }
    if (u.pathname === '/api/test') {
      const n = this.jetzt(); if (d.test && n - d.test < 5000) return json({ fehler: 'Einen Moment' }, 429); if (d.status !== 'aktiv') return json({ status: d.status });
      this.q('UPDATE geraete SET test = ? WHERE id = ?', n, id);
      return json({ status: await this.schicke({ id, abo: JSON.parse(d.abo) }, { art: 'test', titel: 'Testmitteilung', text: 'Mitteilungen von Einlass kommen auf diesem Gerät an.', tag: 'test', spiele: [], start: null }, 300) });
    }
    return json(this.geraetStand(id));
  }
  async speichere(id, b, origin) {
    const abo = pruefeAbo(b.abo); if (!abo) return json({ fehler: 'Mitteilungs-Adresse ungültig' }, 400);
    const n = this.jetzt(), da = this.q('SELECT einst FROM geraete WHERE id = ?', id)[0], S = pruefeEinst(b.einst ?? (da && JSON.parse(da.einst)));
    if (!da && this.q('SELECT COUNT(*) AS n FROM geraete')[0].n >= MAX_GERAETE) return json({ fehler: 'Zu viele Geräte' }, 503);
    if (da) await this.versende(id); // Fälliges noch nach den alten Einstellungen
    if (origin.startsWith('https:') && this.lies('absender') !== origin) this.merke('absender', origin);
    for (const x of this.q('SELECT id FROM geraete WHERE endpoint = ? AND id <> ?', abo.endpoint, id)) this.loesche(x.id); // dasselbe iPhone unter alter Kennung
    this.q(`INSERT INTO geraete (id, einst, endpoint, abo, status, seit, aktiv) VALUES (?, ?, ?, ?, 'aktiv', ?, ?)
      ON CONFLICT (id) DO UPDATE SET einst = excluded.einst, endpoint = excluded.endpoint, abo = excluded.abo, status = 'aktiv', aktiv = excluded.aktiv`, id, JSON.stringify(S), abo.endpoint, JSON.stringify(abo), n, n);
    const d = this.geraete(id)[0]; // Zeitpunkte, die nach neuer Einstellung schon vorbei wären, nicht nachholen
    for (const g of this.spiele()) this.hake(id, plan(S, g, n - STUNDE).filter(x => x.zeit <= n && !d.gesendet.has(x.schluessel)).map(x => x.schluessel));
    return json(this.geraetStand(id));
  }
  geraetStand(id) {
    const d = this.q('SELECT * FROM geraete WHERE id = ?', id)[0], gesehen = {};
    for (const { schluessel } of this.q("SELECT schluessel FROM gesendet WHERE geraet = ? AND schluessel LIKE 'ok|%'", id)) { const [, s, t] = schluessel.split('|'); gesehen[s] = Number(t); }
    return { push: d.status, letzte: d.letzte, gesehen };
  }
  async stand() {
    const n = this.jetzt(), p = this.lies('pruefung');
    return { jetzt: n, schluessel: (await this.schluessel()).oeffentlich, spiele: this.spiele(), pruefung: p ? { ok: p.ok, versuch: p.versuch, fehler: p.fehler, seit: p.seit } : null, planFehler: this.lies('planFehler'),
      hinweise: this.q("SELECT url, titel FROM artikel WHERE status IN ('fehler', 'zweifel') AND erst > ? ORDER BY erst DESC LIMIT 5", n - 14 * TAG) };
  }
  wappen(id) {
    const w = this.q('SELECT typ, daten FROM wappen WHERE id = ? AND typ IS NOT NULL', id)[0]; if (!w) return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    return new Response(w.daten, { headers: { 'content-type': w.typ, 'cache-control': 'public, max-age=2592000', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
  }
}
