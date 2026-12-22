import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isJwt,
  decodeJwt,
  trySmartDecode,
  formatExpiryShort,
  formatRelativeTime,
} from '../lib/decode.js';

function makeJwt(header, payload, sig = 'signature_part') {
  const b64u = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  return `${b64u(header)}.${b64u(payload)}.${sig}`;
}

test('isJwt identifies valid JWT structure and rejects non-JWTs', () => {
  const token = makeJwt({ alg: 'HS256', typ: 'JWT' }, { sub: '123' });
  assert.equal(isJwt(token), true);
  assert.equal(isJwt('not-a-jwt'), false);
  assert.equal(isJwt('a.b'), false);
  assert.equal(isJwt('eyJ.bad!chars.sig'), false);
});

test('decodeJwt parses UTF-8 payloads and computes expiration state', () => {
  const now = Math.floor(Date.now() / 1000);

  const validJwt = makeJwt({ alg: 'RS256' }, { name: 'Павел', iat: now - 60, exp: now + 7200 });
  const valid = decodeJwt(validJwt);
  assert.ok(valid);
  assert.equal(valid.header.alg, 'RS256');
  assert.equal(valid.payload.name, 'Павел');
  assert.equal(valid.expInfo.state, 'valid');
  assert.ok(valid.iatStr);

  const expiringJwt = makeJwt({ alg: 'HS256' }, { exp: now + 300 });
  assert.equal(decodeJwt(expiringJwt).expInfo.state, 'expiring');

  const expiredJwt = makeJwt({ alg: 'HS256' }, { exp: now - 120 });
  assert.equal(decodeJwt(expiredJwt).expInfo.state, 'expired');
});

test('trySmartDecode handles URL-encoded, JSON, URL+JSON, and plain strings', () => {
  const urlJson = trySmartDecode('%7B%22ok%22%3Atrue%7D');
  assert.equal(urlJson.kind, 'URL + JSON');
  assert.equal(urlJson.text, '{\n  "ok": true\n}');

  const rawJson = trySmartDecode('[{"a":1}]');
  assert.equal(rawJson.kind, 'JSON');
  assert.ok(rawJson.text.includes('\n'));

  const urlOnly = trySmartDecode('hello%20world');
  assert.equal(urlOnly.kind, 'URL Decoded');
  assert.equal(urlOnly.text, 'hello world');

  assert.equal(trySmartDecode('plain_token_123'), null);
  assert.equal(trySmartDecode(''), null);
});

test('formatExpiryShort and formatRelativeTime return concise labels', () => {
  const now = Date.now() / 1000;
  assert.deepEqual(formatExpiryShort({ session: true }), { label: 'Session', state: 'session' });
  assert.equal(formatExpiryShort({ session: false, expirationDate: now - 10 }).state, 'expired');
  assert.equal(formatExpiryShort({ session: false, expirationDate: now + 600 }).state, 'soon');
  assert.equal(formatExpiryShort({ session: false, expirationDate: now + 86400 * 5 + 60 }).label, '5d');
  assert.ok(formatRelativeTime(now + 3600).startsWith('in '));
  assert.ok(formatRelativeTime(now - 3600).startsWith('expired '));
});
