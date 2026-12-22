import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toJson,
  toSingleJson,
  toHeaderString,
  toSingleHeader,
  toNetscape,
  toCurl,
  toPlaywright,
  toFetch,
  toPythonRequests,
  toHttpie,
  getHeaderByteSize,
  getExportExtension,
  formatByType,
  detectAndParse,
} from '../lib/formats.js';

const sampleCookies = [
  {
    name: 'session',
    value: 'abc123',
    domain: '.example.com',
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'lax',
    hostOnly: false,
    session: false,
    expirationDate: 1900000000,
    storeId: '0',
  },
  {
    name: 'theme',
    value: 'dark',
    domain: 'example.com',
    path: '/app',
    secure: false,
    httpOnly: false,
    sameSite: 'unspecified',
    hostOnly: true,
    session: true,
  },
];

test('toJson and toSingleJson serialize clean cookie objects', () => {
  const parsed = JSON.parse(toJson(sampleCookies));
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'session');
  assert.equal(parsed[0].expirationDate, 1900000000);
  assert.equal(parsed[1].expirationDate, undefined);

  const single = JSON.parse(toSingleJson(sampleCookies[1]));
  assert.equal(single.name, 'theme');
  assert.equal(single.session, true);
});

test('toHeaderString and toSingleHeader format correctly', () => {
  assert.equal(toHeaderString(sampleCookies), 'session=abc123; theme=dark');
  assert.equal(toSingleHeader(sampleCookies[0]), 'session=abc123');
});

test('toNetscape outputs valid 7-column tab-separated lines', () => {
  const out = toNetscape(sampleCookies);
  assert.ok(out.startsWith('# Netscape HTTP Cookie File'));
  const dataLines = out.split('\n').filter((l) => l && !l.startsWith('#'));
  assert.equal(dataLines.length, 2);
  assert.deepEqual(dataLines[0].split('\t'), [
    '.example.com',
    'TRUE',
    '/',
    'TRUE',
    '1900000000',
    'session',
    'abc123',
  ]);
  assert.deepEqual(dataLines[1].split('\t'), [
    'example.com',
    'FALSE',
    '/app',
    'FALSE',
    '0',
    'theme',
    'dark',
  ]);
});

test('toCurl escapes single quotes safely', () => {
  const cmd = toCurl("https://example.com/a'b", [{ name: 'k', value: "v'1" }]);
  assert.ok(cmd.includes("'https://example.com/a'\\''b'"));
  assert.ok(cmd.includes("-H 'Cookie: k=v'\\''1'"));
});

test('toPlaywright, toFetch, toPythonRequests, toHttpie produce valid outputs', () => {
  const pw = JSON.parse(toPlaywright(sampleCookies));
  assert.equal(pw.cookies.length, 2);
  assert.equal(pw.cookies[0].sameSite, 'Lax');
  assert.equal(pw.cookies[1].expires, -1);

  assert.ok(toFetch('https://example.com', sampleCookies).includes('Cookie: "session=abc123; theme=dark"'));
  assert.ok(toPythonRequests('https://example.com', sampleCookies).includes('"session": "abc123"'));
  assert.ok(toHttpie('https://example.com', sampleCookies).includes("'Cookie:session=abc123; theme=dark'"));
});

test('getHeaderByteSize counts UTF-8 bytes accurately', () => {
  assert.equal(getHeaderByteSize([{ name: 'a', value: 'b' }]), 3);
  assert.equal(getHeaderByteSize([{ name: 'a', value: 'п' }]), 4); // 'a=' (2) + Cyrillic 'п' (2 bytes)
});

test('formatByType and getExportExtension handle all supported types', () => {
  const types = ['json', 'header', 'netscape', 'curl', 'playwright', 'fetch', 'python', 'httpie'];
  for (const t of types) {
    const out = formatByType(t, sampleCookies, 'https://example.com');
    assert.ok(typeof out === 'string' && out.length > 0, `format ${t} empty`);
    assert.ok(getExportExtension(t).length >= 2);
  }
});

test('detectAndParse auto-detects JSON, Netscape, and Cookie Header', () => {
  // JSON array
  const jsonRes = detectAndParse(toJson(sampleCookies), 'https://example.com');
  assert.equal(jsonRes.format, 'json');
  assert.equal(jsonRes.cookies.length, 2);
  assert.equal(jsonRes.errors.length, 0);

  // Netscape including #HttpOnly_ prefix
  const netText = `# Netscape HTTP Cookie File\n#HttpOnly_.example.com\tTRUE\t/\tTRUE\t1900000000\tsid\txyz`;
  const netRes = detectAndParse(netText, 'https://example.com');
  assert.equal(netRes.format, 'netscape');
  assert.equal(netRes.cookies.length, 1);
  assert.equal(netRes.cookies[0].httpOnly, true);
  assert.equal(netRes.cookies[0].value, 'xyz');

  // Header string with "Cookie:" prefix
  const hdrRes = detectAndParse('Cookie: a=1; b=hello=world', 'https://example.com/path');
  assert.equal(hdrRes.format, 'header');
  assert.equal(hdrRes.cookies.length, 2);
  assert.equal(hdrRes.cookies[1].value, 'hello=world');
  assert.equal(hdrRes.cookies[0].domain, 'example.com');
  assert.equal(hdrRes.cookies[0].secure, true);

  // Empty & invalid JSON
  assert.equal(detectAndParse('').format, 'unknown');
  assert.equal(detectAndParse('[invalid json').errors.length, 1);
});
