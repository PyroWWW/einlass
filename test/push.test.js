import test from 'node:test'; import assert from 'node:assert/strict'; import { webcrypto as wc } from 'node:crypto';
import { verschluessle, vapidSchluessel, vapidKopf, pruefeAbo, b64, unb64 } from '../src/push.js';
test('Verschlüsselung entspricht dem Prüfbeispiel aus RFC 8291', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', x = unb64(pub);
  const privateKey = await wc.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64(x.slice(1, 33)), y: b64(x.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const r = await verschluessle('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, { salz: unb64('DGv6ra1nlYgDCS1FRnbzlw'), eigene: { privateKey, oeffentlich: x } });
  assert.equal(b64(r), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('Absender-Ausweis ist gültig signiert und läuft unter 24 Stunden', async () => {
  const s = await vapidSchluessel(), jetzt = Date.UTC(2027, 0, 1), k = await vapidKopf('https://web.push.apple.com/abc', s, 'https://einlass.example.workers.dev', jetzt);
  const [, t, p] = k.match(/^vapid t=([^,]+), k=(.+)$/), [a, b, c] = t.split('.'), inhalt = JSON.parse(new TextDecoder().decode(unb64(b)));
  assert.deepEqual(inhalt, { aud: 'https://web.push.apple.com', exp: jetzt / 1000 + 12 * 3600, sub: 'https://einlass.example.workers.dev' });
  const key = await wc.subtle.importKey('raw', unb64(p), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); assert.ok(await wc.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64(c), new TextEncoder().encode(`${a}.${b}`)));
});
test('Nur echte Push-Dienste werden als Ziel angenommen', () => {
  const keys = { p256dh: b64(new Uint8Array(65).fill(4)), auth: b64(new Uint8Array(16)) }, ok = e => !!pruefeAbo({ endpoint: e, keys });
  assert.ok(ok('https://web.push.apple.com/QABC')); assert.ok(ok('https://fcm.googleapis.com/fcm/send/x'));
  for (const e of ['http://web.push.apple.com/x', 'https://evil.example/x', 'https://web.push.apple.com.evil.example/', 'https://localhost/', 'https://web.push.apple.com:8443/x', 'x']) assert.ok(!ok(e), e);
  assert.equal(pruefeAbo({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'kurz', auth: 'x' } }), null); assert.equal(pruefeAbo(null), null);
});
