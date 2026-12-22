/**
 * chrome.cookies wrapper with safe URL construction, CRUD, and protected-cookie awareness.
 */

import { cookieKey, normalizeDomain } from './storage.js';

/**
 * Construct a valid http(s) URL for chrome.cookies.set / remove.
 */
export function buildCookieUrl(cookie) {
  const protocol = cookie.secure ? 'https:' : 'http:';
  const host = normalizeDomain(cookie.domain) || 'localhost';
  const path = cookie.path && cookie.path.startsWith('/') ? cookie.path : '/';
  return `${protocol}//${host}${path}`;
}

/**
 * Normalize sameSite value for chrome.cookies.set.
 */
export function normalizeSameSite(value) {
  const v = String(value || '').toLowerCase();
  if (v === 'no_restriction' || v === 'none') return 'no_restriction';
  if (v === 'lax') return 'lax';
  if (v === 'strict') return 'strict';
  return 'unspecified';
}

/**
 * Check if a URL can have cookies inspected via chrome.cookies.
 */
export function isEditableUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

export async function getCookiesForUrl(url, storeId) {
  const details = { url };
  if (storeId) details.storeId = storeId;
  const cookies = await chrome.cookies.getAll(details);
  // Sort alphabetically by name, then domain for predictable display
  return cookies.sort((a, b) => {
    const nameCmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;
    return (a.domain || '').localeCompare(b.domain || '');
  });
}

/**
 * Create or update a cookie safely.
 * Respects hostOnly (omits domain) and session (omits expirationDate).
 */
export async function setCookie(input, fallbackUrl = null) {
  const secure = Boolean(input.secure);
  const path = input.path && input.path.startsWith('/') ? input.path : '/';
  const sameSite = normalizeSameSite(input.sameSite);

  // Chrome requires Secure=true when SameSite=no_restriction
  const finalSecure = sameSite === 'no_restriction' ? true : secure;

  let url = fallbackUrl && isEditableUrl(fallbackUrl) ? fallbackUrl : null;
  if (input.domain) {
    url = buildCookieUrl({ ...input, secure: finalSecure, path });
  }
  if (!url) {
    throw new Error('Cannot determine cookie URL without a domain or active page URL.');
  }

  const details = {
    url,
    name: String(input.name ?? ''),
    value: String(input.value ?? ''),
    path,
    secure: finalSecure,
    httpOnly: Boolean(input.httpOnly),
    sameSite,
  };

  if (input.storeId) {
    details.storeId = input.storeId;
  }

  if (!input.hostOnly && input.domain) {
    details.domain = input.domain;
  }

  const isSession = Boolean(input.session) || input.expirationDate === undefined || input.expirationDate === null || input.expirationDate === '';
  if (!isSession) {
    const exp = Number(input.expirationDate);
    if (Number.isFinite(exp)) {
      details.expirationDate = exp;
    }
  }

  return await chrome.cookies.set(details);
}

export async function removeCookie(cookie) {
  const url = buildCookieUrl(cookie);
  const details = {
    url,
    name: cookie.name,
  };
  if (cookie.storeId) details.storeId = cookie.storeId;
  const removed = await chrome.cookies.remove(details);
  return Boolean(removed);
}

/**
 * Remove all cookies in the list except those currently protected.
 */
export async function deleteAllCookies(cookies, protectedMap = {}) {
  let deleted = 0;
  let skippedProtected = 0;
  let failed = 0;

  for (const cookie of cookies) {
    const key = cookieKey(cookie);
    if (key in protectedMap) {
      skippedProtected += 1;
      continue;
    }
    try {
      const ok = await removeCookie(cookie);
      if (ok) deleted += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }

  return { deleted, skippedProtected, failed };
}

/**
 * Compare two cookie objects on editable fields to avoid redundant restore writes.
 */
export function cookiesMatchSnapshot(liveCookie, snapshot) {
  if (!liveCookie || !snapshot) return false;
  if (liveCookie.value !== snapshot.value) return false;
  if (Boolean(liveCookie.secure) !== Boolean(snapshot.secure)) return false;
  if (Boolean(liveCookie.httpOnly) !== Boolean(snapshot.httpOnly)) return false;
  if (normalizeSameSite(liveCookie.sameSite) !== normalizeSameSite(snapshot.sameSite)) return false;
  if (Boolean(liveCookie.session) !== Boolean(snapshot.session)) return false;
  if (!snapshot.session && typeof snapshot.expirationDate === 'number') {
    if (Math.abs((liveCookie.expirationDate || 0) - snapshot.expirationDate) > 2) {
      return false;
    }
  }
  return true;
}

/**
 * Get the cookie storeId matching a tab (supports incognito/normal profiles).
 */
export async function getStoreIdForTab(tabId) {
  try {
    const stores = await chrome.cookies.getAllCookieStores();
    const match = stores.find((s) => Array.isArray(s.tabIds) && s.tabIds.includes(tabId));
    return match ? match.id : undefined;
  } catch {
    return undefined;
  }
}
