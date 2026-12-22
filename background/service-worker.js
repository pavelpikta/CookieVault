/**
 * CookieVault MV3 Background Service Worker
 * - Enforces block rules & protected cookies via chrome.cookies.onChanged.
 * - Logs cookie activity (SET / UPDATE / REMOVE / BLOCKED / RESTORED) in session storage.
 * - Updates toolbar badge with active tab cookie count.
 * - Handles context menu actions and global keyboard commands.
 */

import {
  appendActivity,
  cookieKey,
  getBlockedRules,
  getProtectedCookies,
  getSettings,
  isCookieBlocked,
  isProtectionSuppressed,
} from '../lib/storage.js';
import {
  cookiesMatchSnapshot,
  getActiveTab,
  getCookiesForUrl,
  getStoreIdForTab,
  isEditableUrl,
  removeCookie,
  setCookie,
} from '../lib/cookies.js';
import { toHeaderString, toJson } from '../lib/formats.js';

async function updateBadgeForTab(tab) {
  try {
    const settings = await getSettings();
    if (!settings.showBadge) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    const targetTab = tab || (await getActiveTab());
    if (!targetTab || !isEditableUrl(targetTab.url)) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    const storeId = targetTab.id ? await getStoreIdForTab(targetTab.id) : undefined;
    const cookies = await getCookiesForUrl(targetTab.url, storeId);
    const text = cookies.length > 99 ? '99+' : String(cookies.length);

    await chrome.action.setBadgeText({
      text: cookies.length > 0 ? text : '',
      tabId: targetTab.id,
    });
    await chrome.action.setBadgeBackgroundColor({
      color: '#f38020',
      tabId: targetTab.id,
    });
  } catch {
    // Tab may have closed before badge update completed.
  }
}

async function flashBadge(tabId, text = '✓') {
  try {
    await chrome.action.setBadgeText({ text, tabId });
    await chrome.action.setBadgeBackgroundColor({ color: '#10b981', tabId });
    setTimeout(() => {
      updateBadgeForTab();
    }, 1400);
  } catch {
    // Ignore.
  }
}

async function copyFromTabViaScript(tab, format) {
  if (!tab || !isEditableUrl(tab.url)) return false;
  const storeId = tab.id ? await getStoreIdForTab(tab.id) : undefined;
  const cookies = await getCookiesForUrl(tab.url, storeId);
  const text = format === 'json' ? toJson(cookies, true) : toHeaderString(cookies);

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [text],
    func: async (payload) => {
      try {
        await navigator.clipboard.writeText(payload);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = payload;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
    },
  });
  await flashBadge(tab.id, 'OK');
  return true;
}

function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'cv-parent',
      title: 'CookieVault',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'cv-copy-header',
      parentId: 'cv-parent',
      title: 'Copy cookies as Header',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'cv-copy-json',
      parentId: 'cv-parent',
      title: 'Copy cookies as JSON',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'cv-open-sidepanel',
      parentId: 'cv-parent',
      title: 'Open Side Panel',
      contexts: ['page'],
    });
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === 'cv-copy-header') {
      await copyFromTabViaScript(tab, 'header');
    } else if (info.menuItemId === 'cv-copy-json') {
      await copyFromTabViaScript(tab, 'json');
    } else if (info.menuItemId === 'cv-open-sidepanel' && tab?.windowId) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    }
  } catch (err) {
    console.warn('[CookieVault] contextMenu error:', err);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  try {
    const tab = await getActiveTab();
    if (command === 'open-side-panel' && tab?.windowId) {
      await chrome.sidePanel.open({ windowId: tab.windowId });
    } else if (command === 'copy-header' && tab) {
      await copyFromTabViaScript(tab, 'header');
    }
  } catch (err) {
    console.warn('[CookieVault] command error:', err);
  }
});

chrome.cookies.onChanged.addListener(async (changeInfo) => {
  const { cookie, removed, cause } = changeInfo;
  if (!cookie) return;

  try {
    const key = cookieKey(cookie);
    const [rules, protectedMap] = await Promise.all([
      getBlockedRules(),
      getProtectedCookies(),
    ]);

    // 1. Enforce Block Rules when a cookie is added or updated
    if (!removed && isCookieBlocked(cookie, rules)) {
      await removeCookie(cookie);
      await appendActivity({
        action: 'BLOCKED',
        name: cookie.name,
        domain: cookie.domain,
        valuePreview: (cookie.value || '').slice(0, 60),
      });
      await updateBadgeForTab();
      return;
    }

    // 2. Enforce Protected Cookies (restore if removed or altered externally)
    const snapshot = protectedMap[key];
    if (snapshot) {
      const suppressed = await isProtectionSuppressed(key);
      if (!suppressed) {
        if (removed && cause !== 'overwrite') {
          await setCookie(snapshot);
          await appendActivity({
            action: 'RESTORED',
            name: cookie.name,
            domain: cookie.domain,
            valuePreview: (snapshot.value || '').slice(0, 60),
          });
          await updateBadgeForTab();
          return;
        }
        if (!removed && !cookiesMatchSnapshot(cookie, snapshot)) {
          await setCookie(snapshot);
          await appendActivity({
            action: 'RESTORED',
            name: cookie.name,
            domain: cookie.domain,
            valuePreview: (snapshot.value || '').slice(0, 60),
          });
          await updateBadgeForTab();
          return;
        }
      }
    }

    // Record normal activity (ignore internal overwrite removal pair)
    if (!(removed && cause === 'overwrite')) {
      await appendActivity({
        action: removed ? 'REMOVE' : cause === 'explicit' ? 'SET' : 'UPDATE',
        name: cookie.name,
        domain: cookie.domain,
        valuePreview: (cookie.value || '').slice(0, 60),
      });
    }

    await updateBadgeForTab();
  } catch (err) {
    console.warn('[CookieVault] onChanged error:', err);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await updateBadgeForTab(tab);
  } catch {
    // Ignore closed tabs.
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' || changeInfo.url) {
    if (tab.active) {
      await updateBadgeForTab(tab);
    }
  }
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local' && changes.settings) {
    await updateBadgeForTab();
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  registerContextMenus();
  await updateBadgeForTab();
});
