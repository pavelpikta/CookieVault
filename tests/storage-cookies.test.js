import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cookieKey,
  normalizeDomain,
  domainMatches,
  nameMatches,
  pathMatches,
  isCookieBlocked,
  serializeProtectedCookie,
  diffSnapshots,
  importRulesBackup,
} from '../lib/storage.js';
import {
  buildCookieUrl,
  normalizeSameSite,
  isEditableUrl,
  cookiesMatchSnapshot,
} from '../lib/cookies.js';

test('domain normalization and matching support subdomains and wildcards', () => {
  assert.equal(normalizeDomain('  .Example.COM '), 'example.com');
  assert.equal(domainMatches('sub.example.com', 'example.com'), true);
  assert.equal(domainMatches('example.com', '.example.com'), true);
  assert.equal(domainMatches('notexample.com', 'example.com'), false);
  assert.equal(domainMatches('anything.io', '*'), true);
});

test('nameMatches and pathMatches evaluate exact, contains, and wildcard', () => {
  assert.equal(nameMatches('session_id', 'session_id', 'exact'), true);
  assert.equal(nameMatches('session_id', 'session', 'exact'), false);
  assert.equal(nameMatches('app_session_id', 'session', 'contains'), true);
  assert.equal(nameMatches('_ga_XYZ123', '_ga_*', 'wildcard'), true);
  assert.equal(nameMatches('other', '_ga_*', 'wildcard'), false);
  assert.equal(pathMatches('/api/v1/users', '/api'), true);
  assert.equal(pathMatches('/home', '/api'), false);
});

test('isCookieBlocked respects enabled flag and multi-field rules', () => {
  const rules = [
    { domain: 'tracker.com', name: '_ga*', matchMode: 'wildcard', enabled: true },
    { domain: 'example.com', name: 'disabled_rule', matchMode: 'exact', enabled: false },
  ];
  assert.equal(isCookieBlocked({ domain: '.tracker.com', name: '_ga_123', path: '/' }, rules), true);
  assert.equal(isCookieBlocked({ domain: 'example.com', name: 'disabled_rule', path: '/' }, rules), false);
  assert.equal(isCookieBlocked({ domain: 'example.com', name: '_ga_123', path: '/' }, rules), false);
});

test('diffSnapshots identifies added, changed, removed, and unchanged cookies', () => {
  const cur = [
    { storeId: '0', domain: 'a.com', path: '/', name: 'same', value: '1' },
    { storeId: '0', domain: 'a.com', path: '/', name: 'mod', value: 'new' },
    { storeId: '0', domain: 'a.com', path: '/', name: 'extra', value: 'x' },
  ];
  const snap = [
    { storeId: '0', domain: 'a.com', path: '/', name: 'same', value: '1' },
    { storeId: '0', domain: 'a.com', path: '/', name: 'mod', value: 'old' },
    { storeId: '0', domain: 'a.com', path: '/', name: 'gone', value: 'y' },
  ];
  const diff = diffSnapshots(cur, snap);
  assert.equal(diff.unchanged, 1);
  assert.equal(diff.added.map((c) => c.name).join(','), 'extra');
  assert.equal(diff.removed.map((c) => c.name).join(','), 'gone');
  assert.equal(diff.changed.length, 1);
  assert.equal(diff.changed[0].before, 'old');
  assert.equal(diff.changed[0].after, 'new');
});

test('cookie helpers build valid URLs, normalize SameSite, and compare snapshots', () => {
  assert.equal(buildCookieUrl({ domain: '.example.com', path: '/app', secure: true }), 'https://example.com/app');
  assert.equal(buildCookieUrl({ domain: 'localhost', path: '/', secure: false }), 'http://localhost/');
  assert.equal(normalizeSameSite('None'), 'no_restriction');
  assert.equal(normalizeSameSite('STRICT'), 'strict');
  assert.equal(normalizeSameSite('weird'), 'unspecified');
  assert.equal(isEditableUrl('https://example.com'), true);
  assert.equal(isEditableUrl('edge://extensions'), false);
  assert.equal(isEditableUrl(''), false);

  const live = { name: 'a', value: '1', domain: 'x.com', path: '/', secure: true, httpOnly: false, sameSite: 'lax', session: false, expirationDate: 1900000000 };
  const snap = serializeProtectedCookie(live);
  assert.equal(cookieKey(live), '0|x.com|/|a');
  assert.equal(cookiesMatchSnapshot(live, snap), true);
  assert.equal(cookiesMatchSnapshot({ ...live, value: '2' }, snap), false);
});

test('importRulesBackup strips dangerous keys, sanitizes ids, and ignores invalid entries', async () => {
  const mem = {};
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          return typeof key === 'string' ? { [key]: mem[key] } : { ...mem };
        },
        async set(obj) {
          Object.assign(mem, obj);
        },
      },
    },
  };

  const payload = {
    protectedCookies: {
      ['__proto__']: { name: 'evil' },
      '0|a.com|/|ok': { name: 'ok', value: '1', domain: 'a.com', path: '/' },
      'bad': 'not-an-object',
    },
    blockedRules: [
      { id: 'r1"><img src=x>', domain: '.Tracker.COM', name: '_ga', matchMode: 'exact', enabled: true },
    ],
    snapshots: [
      { id: 's1"><script>alert(1)</script>', name: 'Main', domain: 'Example.COM', cookies: [{ name: 'sid', value: 'xyz', domain: 'example.com' }] },
      { id: 'bad', name: 'NoCookies' },
    ],
    settings: {
      theme: 'light',
      unexpectedKey: 'ignored',
    },
  };

  const res = await importRulesBackup(payload, { merge: false });
  assert.equal(res.protectedCount, 1);
  assert.equal(res.blockedCount, 1);
  assert.equal(res.snapshotCount, 1);
  assert.equal(mem.blockedRules[0].id.includes('<'), false);
  assert.equal(mem.snapshots[0].id.includes('<'), false);
  assert.equal(mem.settings.theme, 'light');
  assert.equal('unexpectedKey' in mem.settings, false);
});
