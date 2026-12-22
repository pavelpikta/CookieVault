/**
 * Local storage schema and helpers for CookieVault.
 * All state lives in chrome.storage.local (100% offline).
 */

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'dark', // 'system' | 'dark' | 'light'
  density: 'comfort', // 'comfort' | 'compact' | 'minimal' | 'table'
  language: 'en', // 'en' | 'ru'
  popupWidth: 430, // 360..800 (Edge popup max)
  popupHeight: 590, // 420..600 (Edge popup max)
  showBadge: true,
  confirmDeleteAll: true,
  defaultExportFormat: 'json', // 'json' | 'header' | 'netscape' | 'curl'
  autoRefreshSidePanel: true,
  showValuesInline: true,
});

const STORAGE_KEYS = {
  PROTECTED: 'protectedCookies',
  BLOCKED: 'blockedRules',
  SETTINGS: 'settings',
  SUPPRESS: 'suppressionTokens',
  SNAPSHOTS: 'snapshots',
  ACTIVITY: 'activityLog',
  PINNED: 'pinnedKeys',
};

/**
 * Canonical unique key for a cookie across stores, domains, paths, and names.
 */
export function cookieKey(cookie) {
  const storeId = cookie.storeId || '0';
  const domain = (cookie.domain || '').toLowerCase();
  const path = cookie.path || '/';
  const name = cookie.name || '';
  return `${storeId}|${domain}|${path}|${name}`;
}

/**
 * Snapshot only the persistent attributes needed to restore a cookie.
 */
export function serializeProtectedCookie(cookie) {
  const snapshot = {
    name: cookie.name,
    value: cookie.value ?? '',
    domain: cookie.domain || '',
    path: cookie.path || '/',
    secure: Boolean(cookie.secure),
    httpOnly: Boolean(cookie.httpOnly),
    sameSite: cookie.sameSite || 'unspecified',
    hostOnly: Boolean(cookie.hostOnly),
    storeId: cookie.storeId || '0',
    protectedAt: Date.now(),
  };
  if (typeof cookie.expirationDate === 'number' && !cookie.session) {
    snapshot.expirationDate = cookie.expirationDate;
    snapshot.session = false;
  } else {
    snapshot.session = true;
  }
  return snapshot;
}

export async function getSettings() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(result[STORAGE_KEYS.SETTINGS] || {}) };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
  return next;
}

export async function getProtectedCookies() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.PROTECTED);
  return result[STORAGE_KEYS.PROTECTED] || {};
}

export async function protectCookie(cookie) {
  const map = await getProtectedCookies();
  const key = cookieKey(cookie);
  map[key] = serializeProtectedCookie(cookie);
  await chrome.storage.local.set({ [STORAGE_KEYS.PROTECTED]: map });
  return map;
}

export async function unprotectCookie(keyOrCookie) {
  const map = await getProtectedCookies();
  const key = typeof keyOrCookie === 'string' ? keyOrCookie : cookieKey(keyOrCookie);
  if (key in map) {
    delete map[key];
    await chrome.storage.local.set({ [STORAGE_KEYS.PROTECTED]: map });
  }
  return map;
}

export async function clearProtectedCookies() {
  await chrome.storage.local.set({ [STORAGE_KEYS.PROTECTED]: {} });
  return {};
}

export async function getBlockedRules() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.BLOCKED);
  return Array.isArray(result[STORAGE_KEYS.BLOCKED]) ? result[STORAGE_KEYS.BLOCKED] : [];
}

function generateRuleId() {
  return `rule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export async function addBlockedRule({
  domain = '',
  name = '',
  path = '',
  matchMode = 'exact',
  enabled = true,
}) {
  const rules = await getBlockedRules();
  const normalizedDomain = normalizeDomain(domain);
  const normalizedName = name.trim();
  const normalizedPath = path.trim();

  // Deduplicate identical rules
  const existing = rules.find(
    (r) =>
      r.domain === normalizedDomain &&
      r.name === normalizedName &&
      r.path === normalizedPath &&
      r.matchMode === matchMode
  );
  if (existing) {
    if (!existing.enabled && enabled) {
      existing.enabled = true;
      await chrome.storage.local.set({ [STORAGE_KEYS.BLOCKED]: rules });
    }
    return rules;
  }

  rules.unshift({
    id: generateRuleId(),
    domain: normalizedDomain,
    name: normalizedName,
    path: normalizedPath,
    matchMode,
    enabled: Boolean(enabled),
    createdAt: Date.now(),
  });
  await chrome.storage.local.set({ [STORAGE_KEYS.BLOCKED]: rules });
  return rules;
}

export async function removeBlockedRule(id) {
  const rules = await getBlockedRules();
  const next = rules.filter((r) => r.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEYS.BLOCKED]: next });
  return next;
}

export async function toggleBlockedRule(id, enabled) {
  const rules = await getBlockedRules();
  const target = rules.find((r) => r.id === id);
  if (target) {
    target.enabled = typeof enabled === 'boolean' ? enabled : !target.enabled;
    await chrome.storage.local.set({ [STORAGE_KEYS.BLOCKED]: rules });
  }
  return rules;
}

export async function clearBlockedRules() {
  await chrome.storage.local.set({ [STORAGE_KEYS.BLOCKED]: [] });
  return [];
}

/**
 * Strip leading dots and lowercase for consistent domain matching.
 */
export function normalizeDomain(domain) {
  return (domain || '').trim().toLowerCase().replace(/^\.+/, '');
}

/**
 * Returns true if cookieDomain matches ruleDomain (exact or subdomain).
 */
export function domainMatches(cookieDomain, ruleDomain) {
  const c = normalizeDomain(cookieDomain);
  const r = normalizeDomain(ruleDomain);
  if (!r || r === '*') return true;
  if (r.startsWith('*.')) {
    const base = r.slice(2);
    return c === base || c.endsWith(`.${base}`);
  }
  return c === r || c.endsWith(`.${r}`);
}

function wildcardToRegex(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

export function nameMatches(cookieName, ruleName, matchMode = 'exact') {
  if (!ruleName || ruleName === '*') return true;
  const name = cookieName || '';
  if (matchMode === 'contains') {
    return name.toLowerCase().includes(ruleName.toLowerCase());
  }
  if (matchMode === 'wildcard') {
    return wildcardToRegex(ruleName).test(name);
  }
  return name === ruleName;
}

export function pathMatches(cookiePath, rulePath) {
  if (!rulePath) return true;
  return (cookiePath || '/').startsWith(rulePath);
}

/**
 * Check whether a cookie matches any enabled block rule.
 */
export function isCookieBlocked(cookie, rules) {
  if (!Array.isArray(rules) || rules.length === 0) return false;
  return rules.some(
    (rule) =>
      rule.enabled !== false &&
      domainMatches(cookie.domain, rule.domain) &&
      nameMatches(cookie.name, rule.name, rule.matchMode) &&
      pathMatches(cookie.path, rule.path)
  );
}

/**
 * Short-lived suppression token stored in chrome.storage.session so intentional
 * UI edits/deletes of protected cookies aren't immediately reverted by the SW.
 */
export async function suppressProtectionBriefly(key, durationMs = 2500) {
  try {
    const result = await chrome.storage.session.get(STORAGE_KEYS.SUPPRESS);
    const map = result[STORAGE_KEYS.SUPPRESS] || {};
    const now = Date.now();
    // Prune expired tokens
    for (const [k, exp] of Object.entries(map)) {
      if (exp < now) delete map[k];
    }
    map[key] = now + durationMs;
    await chrome.storage.session.set({ [STORAGE_KEYS.SUPPRESS]: map });
  } catch {
    // Session storage might be unavailable in older contexts; fail gracefully.
  }
}

export async function isProtectionSuppressed(key) {
  try {
    const result = await chrome.storage.session.get(STORAGE_KEYS.SUPPRESS);
    const map = result[STORAGE_KEYS.SUPPRESS] || {};
    return typeof map[key] === 'number' && map[key] > Date.now();
  } catch {
    return false;
  }
}

export async function exportRulesBackup() {
  const [protectedCookies, blockedRules, snapshots, settings] = await Promise.all([
    getProtectedCookies(),
    getBlockedRules(),
    getSnapshots(),
    getSettings(),
  ]);
  return {
    app: 'CookieVault',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    protectedCookies,
    blockedRules,
    snapshots,
    settings,
  };
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeId(raw, prefix = 'id') {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned.length > 0 && cleaned.length <= 64) return cleaned;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export async function importRulesBackup(data, { merge = true } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid backup JSON object.');
  }
  const updates = {};

  if (data.protectedCookies && typeof data.protectedCookies === 'object' && !Array.isArray(data.protectedCookies)) {
    const current = merge ? await getProtectedCookies() : {};
    const nextProtected = { ...current };
    for (const [k, v] of Object.entries(data.protectedCookies)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.name !== 'string') continue;
      nextProtected[k] = serializeProtectedCookie(v);
    }
    updates[STORAGE_KEYS.PROTECTED] = nextProtected;
  }

  if (Array.isArray(data.blockedRules)) {
    const current = merge ? await getBlockedRules() : [];
    const seen = new Set(
      current.map((r) => `${r.domain}|${r.name}|${r.path}|${r.matchMode}`)
    );
    const merged = [...current];
    for (const rule of data.blockedRules) {
      if (!rule || typeof rule !== 'object' || Array.isArray(rule)) continue;
      const sig = `${normalizeDomain(rule.domain)}|${rule.name || ''}|${rule.path || ''}|${rule.matchMode || 'exact'}`;
      if (!seen.has(sig)) {
        seen.add(sig);
        merged.push({
          id: sanitizeId(rule.id, 'rule'),
          domain: normalizeDomain(rule.domain),
          name: String(rule.name || '').trim(),
          path: String(rule.path || '').trim(),
          matchMode: ['exact', 'contains', 'wildcard'].includes(rule.matchMode)
            ? rule.matchMode
            : 'exact',
          enabled: rule.enabled !== false,
          createdAt: Number.isFinite(rule.createdAt) ? rule.createdAt : Date.now(),
        });
      }
    }
    updates[STORAGE_KEYS.BLOCKED] = merged;
  }

  if (Array.isArray(data.snapshots)) {
    const current = merge ? await getSnapshots() : [];
    const seenIds = new Set(current.map((s) => s.id));
    const merged = [...current];
    for (const snap of data.snapshots) {
      if (!snap || typeof snap !== 'object' || !Array.isArray(snap.cookies)) continue;
      const safeId = sanitizeId(snap.id, 'snap');
      if (seenIds.has(safeId)) continue;
      seenIds.add(safeId);
      const cleanCookies = snap.cookies
        .filter((c) => c && typeof c === 'object' && typeof c.name === 'string')
        .map((c) => serializeProtectedCookie(c));
      merged.push({
        id: safeId,
        name: String(snap.name || 'Snapshot').trim(),
        domain: normalizeDomain(snap.domain),
        cookies: cleanCookies,
        count: cleanCookies.length,
        createdAt: Number.isFinite(snap.createdAt) ? snap.createdAt : Date.now(),
      });
    }
    updates[STORAGE_KEYS.SNAPSHOTS] = merged;
  }

  if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
    const current = await getSettings();
    const safeSettings = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
      if (Object.prototype.hasOwnProperty.call(data.settings, k)) {
        safeSettings[k] = data.settings[k];
      }
    }
    updates[STORAGE_KEYS.SETTINGS] = { ...current, ...safeSettings };
  }

  await chrome.storage.local.set(updates);
  return {
    protectedCount: Object.keys(updates[STORAGE_KEYS.PROTECTED] || {}).length,
    blockedCount: (updates[STORAGE_KEYS.BLOCKED] || []).length,
    snapshotCount: (updates[STORAGE_KEYS.SNAPSHOTS] || []).length,
  };
}

/* ---------- Snapshots / Profiles ---------- */

export async function getSnapshots() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SNAPSHOTS);
  return Array.isArray(result[STORAGE_KEYS.SNAPSHOTS]) ? result[STORAGE_KEYS.SNAPSHOTS] : [];
}

export async function saveSnapshot({ name, domain, cookies }) {
  const snapshots = await getSnapshots();
  const normalizedDomain = normalizeDomain(domain);
  const cleanCookies = cookies.map((c) => serializeProtectedCookie(c));
  const entry = {
    id: `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: (name || 'Snapshot').trim(),
    domain: normalizedDomain,
    cookies: cleanCookies,
    count: cleanCookies.length,
    createdAt: Date.now(),
  };
  snapshots.unshift(entry);
  await chrome.storage.local.set({ [STORAGE_KEYS.SNAPSHOTS]: snapshots });
  return snapshots;
}

export async function deleteSnapshot(id) {
  const snapshots = await getSnapshots();
  const next = snapshots.filter((s) => s.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEYS.SNAPSHOTS]: next });
  return next;
}

/**
 * Compare current cookies against a saved snapshot.
 * Returns { added, removed, changed, unchanged }.
 */
export function diffSnapshots(currentCookies, snapshotCookies) {
  const curMap = new Map(currentCookies.map((c) => [cookieKey(c), c]));
  const snapMap = new Map(snapshotCookies.map((c) => [cookieKey(c), c]));

  const added = [];
  const removed = [];
  const changed = [];
  let unchanged = 0;

  for (const [key, cur] of curMap) {
    if (!snapMap.has(key)) {
      added.push(cur);
    } else {
      const prev = snapMap.get(key);
      if (prev.value !== cur.value) {
        changed.push({ name: cur.name, domain: cur.domain, before: prev.value, after: cur.value });
      } else {
        unchanged += 1;
      }
    }
  }

  for (const [key, prev] of snapMap) {
    if (!curMap.has(key)) {
      removed.push(prev);
    }
  }

  return { added, removed, changed, unchanged };
}

/* ---------- Live Activity Log (chrome.storage.session) ---------- */

const MAX_ACTIVITY_ENTRIES = 100;

export async function getActivityLog() {
  try {
    const result = await chrome.storage.session.get(STORAGE_KEYS.ACTIVITY);
    return Array.isArray(result[STORAGE_KEYS.ACTIVITY]) ? result[STORAGE_KEYS.ACTIVITY] : [];
  } catch {
    return [];
  }
}

export async function appendActivity(entry) {
  try {
    const log = await getActivityLog();
    log.unshift({
      id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      ...entry,
    });
    if (log.length > MAX_ACTIVITY_ENTRIES) {
      log.length = MAX_ACTIVITY_ENTRIES;
    }
    await chrome.storage.session.set({ [STORAGE_KEYS.ACTIVITY]: log });
  } catch {
    // Ignore if session storage unavailable.
  }
}

export async function clearActivityLog() {
  try {
    await chrome.storage.session.set({ [STORAGE_KEYS.ACTIVITY]: [] });
  } catch {
    // Ignore.
  }
}

/* ---------- Pinned / Favorite Keys ---------- */

export async function getPinnedKeys() {
  const result = await chrome.storage.local.get(STORAGE_KEYS.PINNED);
  return Array.isArray(result[STORAGE_KEYS.PINNED]) ? result[STORAGE_KEYS.PINNED] : [];
}

export async function togglePinnedKey(key) {
  const list = await getPinnedKeys();
  const idx = list.indexOf(key);
  if (idx >= 0) list.splice(idx, 1);
  else list.unshift(key);
  await chrome.storage.local.set({ [STORAGE_KEYS.PINNED]: list });
  return list;
}
