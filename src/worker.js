// Dünne Hülle um den Kern: Cloudflare-Anbindung, Wecker und Verteilung der Anfragen.
import { DurableObject } from 'cloudflare:workers';
import { Kern } from './kern.js';

const zentrale = env => env.ZENTRALE.getByName('zentrale', { locationHint: 'weur' });

/** Eine einzige Instanz mit eigener Datenbank. Sie stellt sich selbst den Wecker auf die Sekunde genau. */
export class Zentrale extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.kern = new Kern({ sql: ctx.storage.sql, fetch: (...a) => fetch(...a), jetzt: () => Date.now() });
  }
  async stelle() {
    const soll = Math.max(Date.now() + 200, this.kern.naechster()), ist = await this.ctx.storage.getAlarm();
    if (ist === null || Math.abs(ist - soll) > 500) await this.ctx.storage.setAlarm(soll);
  }
  async alarm() {
    try { await this.kern.tick(); await this.stelle(); }
    catch (e) { console.error('Takt fehlgeschlagen', e); await this.ctx.storage.setAlarm(Date.now() + 60000); }
  }
  /** Sicherheitsnetz: Der Zeitplan von Cloudflare stellt den Wecker neu, falls er je fehlt. */
  async wache() { await this.stelle(); }
  async fetch(r) {
    try { const a = await this.kern.anfrage(r); if (r.method !== 'GET' || !(await this.ctx.storage.getAlarm())) await this.stelle(); return a; }
    catch (e) { console.error('Anfrage fehlgeschlagen', e); return Response.json({ fehler: 'Serverfehler' }, { status: 500 }); }
  }
}
export default {
  fetch: (r, env) => zentrale(env).fetch(r),
  scheduled: (_, env, ctx) => ctx.waitUntil(zentrale(env).wache()),
};
