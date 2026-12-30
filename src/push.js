// Web Push ohne Fremdbibliothek: Verschlüsselung nach RFC 8291, Absender-Ausweis (VAPID) nach RFC 8292.
const enc = new TextEncoder();
export const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const verbinde = (...t) => { const r = new Uint8Array(t.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of t) { r.set(x, i); i += x.length; } return r; };
async function hkdf(salz, stoff, info, laenge) {
  const k = await crypto.subtle.importKey('raw', stoff, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salz, info }, k, laenge * 8));
}
export async function verschluessle(text, abo, test) {
  const p256 = { name: 'ECDH', namedCurve: 'P-256' }, ziel = unb64(abo.p256dh), auth = unb64(abo.auth), salz = test?.salz ?? crypto.getRandomValues(new Uint8Array(16));
  let eigene = test?.eigene;
  if (!eigene) { const k = await crypto.subtle.generateKey(p256, true, ['deriveBits']); eigene = { privateKey: k.privateKey, oeffentlich: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) }; }
  const geheim = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ziel, p256, false, []) }, eigene.privateKey, 256));
  const ikm = await hkdf(auth, geheim, verbinde(enc.encode('WebPush: info\0'), ziel, eigene.oeffentlich), 32);
  const cek = await hkdf(salz, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(salz, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const k = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, verbinde(enc.encode(text), Uint8Array.of(2))));
  return verbinde(salz, Uint8Array.of(0, 0, 16, 0, eigene.oeffentlich.length), eigene.oeffentlich, inhalt);
}
export async function vapidSchluessel() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { oeffentlich: b64(await crypto.subtle.exportKey('raw', k.publicKey)), privat: await crypto.subtle.exportKey('jwk', k.privateKey) };
}
export async function vapidKopf(endpoint, s, absender, jetzt = Date.now()) {
  const teil = o => b64(enc.encode(JSON.stringify(o))), k = await crypto.subtle.importKey('jwk', s.privat, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const kopf = `${teil({ typ: 'JWT', alg: 'ES256' })}.${teil({ aud: new URL(endpoint).origin, exp: Math.floor(jetzt / 1000) + 12 * 3600, sub: absender })}`;
  return `vapid t=${kopf}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(kopf)))}, k=${s.oeffentlich}`;
}
const DIENSTE = /^(web\.push\.apple\.com|[\w-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.notify\.windows\.com)$/;
/** Nur bekannte Push-Dienste zulassen, damit der Server nicht als Schleuder für fremde Adressen dient. */
export function pruefeAbo(a) {
  try {
    const u = new URL(a.endpoint), k = a.keys;
    if (u.protocol !== 'https:' || u.port || u.username || !DIENSTE.test(u.hostname) || a.endpoint.length > 1000) return null;
    if (unb64(k.p256dh).length !== 65 || unb64(k.auth).length !== 16) return null;
    return { endpoint: u.href, keys: { p256dh: k.p256dh, auth: k.auth } };
  } catch { return null; }
}
/** @returns 'ok' | 'weg' (Abo ungültig) | 'spaeter' (vorübergehend) | 'fehler' */
export async function sende(abo, inhalt, { schluessel, absender, fetch: f = fetch, jetzt = Date.now(), ttl = 3600 }) {
  try {
    const r = await f(abo.endpoint, { method: 'POST', redirect: 'manual', headers: { authorization: await vapidKopf(abo.endpoint, schluessel, absender, jetzt), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(ttl), urgency: 'high' }, body: await verschluessle(JSON.stringify(inhalt), abo.keys) });
    await r.body?.cancel?.();
    const status = r.ok ? 'ok' : [400, 404, 410].includes(r.status) ? 'weg' : [401, 403, 429].includes(r.status) || r.status >= 500 ? 'spaeter' : 'fehler';
    return { status, code: r.status };
  } catch { return { status: 'spaeter', code: 0 }; }
}
