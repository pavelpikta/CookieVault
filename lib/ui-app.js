/**
 * Shared UI Controller for CookieVault Popup and Side Panel.
 * Includes:
 * - Cookie CRUD, Protect/Lock, Block rules, Search/Filters, Scope (This/All), Sort, Bulk select
 * - JWT / URL / JSON decoder, Expiry badges, Value masking, Undo toast, Keyboard shortcuts
 * - Snapshots / Profiles with Diff view
 * - Multi-format Copy/Export (JSON, Header, Netscape, cURL, Playwright, fetch, Python, HTTPie)
 * - localStorage & sessionStorage manager
 * - Live Activity Watcher
 */

import {
  addBlockedRule,
  clearActivityLog,
  cookieKey,
  deleteSnapshot,
  diffSnapshots,
  getActivityLog,
  getPinnedKeys,
  getProtectedCookies,
  getSettings,
  getSnapshots,
  normalizeDomain,
  protectCookie,
  saveSettings,
  saveSnapshot,
  suppressProtectionBriefly,
  togglePinnedKey,
  unprotectCookie,
} from './storage.js';
import { isSensitiveCookieName, t } from './i18n.js';
import {
  deleteAllCookies,
  getActiveTab,
  getCookiesForUrl,
  getStoreIdForTab,
  isEditableUrl,
  removeCookie,
  setCookie,
} from './cookies.js';
import {
  detectAndParse,
  formatByType,
  getExportExtension,
  getHeaderByteSize,
  toCurl,
  toHeaderString,
  toJson,
  toNetscape,
  toSingleHeader,
} from './formats.js';
import {
  formatExpiryShort,
  isJwt,
} from './decode.js';
import {
  clearWebStorage,
  readWebStorage,
  setWebStorageItem,
} from './web-storage.js';
import { ICONS } from './ui/icons.js';
import {
  applyTheme,
  buildDecodedPane,
  clampPopupSize,
  escapeHtml,
  formatBytes,
  fromDatetimeLocalValue,
  sameSiteLabel,
  showToast,
  toDatetimeLocalValue,
} from './ui/dom.js';
import { buildShell } from './ui/shell.js';
import { renderWebStorage } from './ui/render-web-storage.js';
import { renderActivity } from './ui/render-activity.js';

const state = {
  surface: document.body.dataset.surface || 'popup',
  activeTabView: 'cookies', // 'cookies' | 'localStorage' | 'sessionStorage' | 'activity'
  tab: null,
  storeId: undefined,
  cookies: [],
  scope: 'site', // 'site' | 'all'
  sortBy: 'name', // 'name' | 'expiry' | 'size'
  selectedKeys: new Set(),
  protectedMap: {},
  pinnedKeys: [],
  regexMode: false,
  snapshots: [],
  diffSnapshotId: null,
  webStorageItems: [],
  webStorageError: null,
  activityLog: [],
  settings: null,
  searchQuery: '',
  activeFilter: 'all',
  filtersOpen: false,
  expandedKey: null,
  valuesMasked: false,
  inspectorMode: 'raw',
  exportFormat: 'json',
};

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label}`, 'success');
  } catch {
    showToast('Clipboard copy failed', 'error');
  }
}

function applyDensity(density) {
  document.body.dataset.density = density || 'comfort';
}

function applyPopupSize(settings) {
  if (state.surface !== 'popup') return;
  const { width, height } = clampPopupSize(settings?.popupWidth, settings?.popupHeight);
  document.body.style.width = `${width}px`;
  document.body.style.height = `${height}px`;
}

function applyLanguage() {
  const lang = state.settings?.language || 'en';
  const setText = (sel, key) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = t(lang, key);
  };
  const setPlaceholder = (sel, key) => {
    const el = document.querySelector(sel);
    if (el) el.placeholder = t(lang, key);
  };

  setText('[data-view="cookies"]', 'tab_cookies');
  setText('[data-view="localStorage"]', 'tab_local');
  setText('[data-view="sessionStorage"]', 'tab_session');
  setText('[data-view="activity"]', 'tab_activity');

  setText('[data-filter="all"]', 'filter_all');
  setText('[data-filter="protected"]', 'filter_protected');
  setText('[data-filter="session"]', 'filter_session');
  setText('[data-filter="httponly"]', 'filter_httponly');
  setText('[data-filter="secure"]', 'filter_secure');
  setText('[data-scope="site"]', 'scope_site');
  setText('[data-scope="all"]', 'scope_all');
  setText('#sort-select option[value="name"]', 'sort_name');
  setText('#sort-select option[value="expiry"]', 'sort_expiry');
  setText('#sort-select option[value="size"]', 'sort_size');

  setText('#tool-add span', 'btn_add');
  setText('#tool-delete-all span', 'btn_delete_all');
  setText('#tool-block-all span', 'btn_block_all');
  setText('#tool-refresh span', 'btn_refresh');
  setText('#tool-import span', 'btn_import');
  setText('#tool-export span', 'btn_export');
  setText('#quick-copy-bar .quick-copy-label', 'copy_label');
  setText('#bulk-copy', 'btn_copy');
  setText('#bulk-protect', 'btn_protect');
  setText('#bulk-delete', 'btn_delete');
  setText('#bulk-clear', 'btn_clear');
  setText('#ws-export', 'btn_export');
  setText('#ws-import', 'btn_import');
  setText('#ws-clear', 'btn_clear');
  setText('#activity-header span', 'activity_caption');
  setText('#activity-clear', 'btn_clear');

  setText('#modal-add-title', 'modal_add_title');
  setText('#form-add-cookie [type="submit"]', 'btn_create_cookie');
  setText('#form-add-cookie [data-close-modal="modal-add"]', 'btn_cancel');
  setText('#modal-snap-title', 'snapshots_title');
  setText('#form-save-snapshot [type="submit"]', 'btn_save_current');
  setText('#form-copy-domain [type="submit"]', 'btn_copy');
  setText('#modal-export-title', 'export_title');
  setText('#btn-export-download', 'btn_download');
  setText('#btn-export-copy', 'btn_copy');
  setText('#modal-import-title', 'import_title');
  setText('#btn-import-file', 'btn_choose_file');
  setText('#btn-import-submit', 'import_submit');
  setText('#modal-import [data-close-modal="modal-import"]', 'btn_cancel');
  setText('#modal-ws-title', 'ws_add_title');
  setText('#form-ws-item [type="submit"]', 'btn_save');
  setText('#form-ws-item [data-close-modal="modal-ws"]', 'btn_cancel');

  setPlaceholder('#search-input', 'search_placeholder');
  setPlaceholder('#snap-name', 'snapshots_placeholder');
  setPlaceholder('#target-domain', 'copy_domain_placeholder');
}

function makeMatcher(rawQuery) {
  const q = rawQuery.trim();
  const input = document.getElementById('search-input');
  if (!q) {
    if (input) input.classList.remove('regex-invalid');
    return () => true;
  }
  if (state.regexMode) {
    try {
      const re = new RegExp(q, 'i');
      if (input) input.classList.remove('regex-invalid');
      return (str) => re.test(str || '');
    } catch {
      if (input) input.classList.add('regex-invalid');
      return () => false;
    }
  }
  if (input) input.classList.remove('regex-invalid');
  const lower = q.toLowerCase();
  return (str) => (str || '').toLowerCase().includes(lower);
}

function getFilteredCookies() {
  const match = makeMatcher(state.searchQuery);
  const pinnedSet = new Set(state.pinnedKeys);
  const list = state.cookies.filter((c) => {
    const isProtected = cookieKey(c) in state.protectedMap;
    if (state.activeFilter === 'protected' && !isProtected) return false;
    if (state.activeFilter === 'session' && !c.session) return false;
    if (state.activeFilter === 'httponly' && !c.httpOnly) return false;
    if (state.activeFilter === 'secure' && !c.secure) return false;

    return match(c.name) || match(c.value) || match(c.domain);
  });

  const sorted = [...list].sort((a, b) => {
    const ap = pinnedSet.has(cookieKey(a)) ? 0 : 1;
    const bp = pinnedSet.has(cookieKey(b)) ? 0 : 1;
    if (ap !== bp) return ap - bp;

    if (state.sortBy === 'expiry') {
      const ae = a.session ? Number.MAX_SAFE_INTEGER : a.expirationDate || 0;
      const be = b.session ? Number.MAX_SAFE_INTEGER : b.expirationDate || 0;
      return ae - be;
    }
    if (state.sortBy === 'size') {
      return (b.value || '').length - (a.value || '').length;
    }
    const n = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    return n !== 0 ? n : (a.domain || '').localeCompare(b.domain || '');
  });
  return sorted;
}

function renderCookieCard(cookie) {
  const key = cookieKey(cookie);
  const isProtected = key in state.protectedMap;
  const isPinned = state.pinnedKeys.includes(key);
  const isExpanded = state.expandedKey === key;
  const isChecked = state.selectedKeys.has(key);
  const ssLabel = sameSiteLabel(cookie.sameSite);
  const showInline = state.settings?.showValuesInline !== false;

  const card = document.createElement('div');
  card.className = `cookie-card${isExpanded ? ' expanded' : ''}${isProtected ? ' protected' : ''}`;
  card.dataset.key = key;

  const badges = [];
  const jwtMatch = isJwt(cookie.value);
  const expiry = formatExpiryShort(cookie);
  const sensitive = isSensitiveCookieName(cookie.name);
  if (isProtected) badges.push(`<span class="badge badge-protected">Locked</span>`);
  if (jwtMatch) badges.push(`<span class="badge badge-jwt">JWT</span>`);
  if (cookie.httpOnly) badges.push(`<span class="badge badge-httponly">HttpOnly</span>`);
  else if (sensitive) badges.push(`<span class="badge badge-warn-sec" title="Sensitive cookie name without HttpOnly flag">No HttpOnly</span>`);
  if (cookie.secure) badges.push(`<span class="badge badge-secure">Secure</span>`);
  else if (sensitive) badges.push(`<span class="badge badge-warn-sec" title="Sensitive cookie name without Secure flag">Insecure</span>`);
  if (expiry.state === 'expired') badges.push(`<span class="badge badge-expired">Expired</span>`);
  else if (expiry.state === 'soon') badges.push(`<span class="badge badge-exp-soon">${expiry.label}</span>`);
  else badges.push(`<span class="badge">${expiry.label}</span>`);
  if (ssLabel) badges.push(`<span class="badge">${ssLabel}</span>`);

  card.innerHTML = `
    <div class="cookie-summary" data-action="toggle">
      <div class="cookie-top-row">
        <div class="cookie-title-wrap">
          <input type="checkbox" class="cookie-check" data-action="select" ${isChecked ? 'checked' : ''} aria-label="Select ${escapeHtml(cookie.name)}" />
          <span class="chevron">${ICONS.chevron}</span>
          <span class="cookie-name" title="${escapeHtml(cookie.name)}">${escapeHtml(cookie.name)}</span>
        </div>
        <div class="cookie-row-actions">
          <button class="icon-btn pin${isPinned ? ' active' : ''}" data-action="toggle-pin" title="${isPinned ? 'Unpin' : 'Pin to top'}">${isPinned ? ICONS.starFilled : ICONS.star}</button>
          <button class="icon-btn" data-action="copy-one" title="Copy name=value">${ICONS.copy}</button>
          <button class="icon-btn warning${isProtected ? ' active' : ''}" data-action="toggle-protect" title="${isProtected ? 'Unlock cookie' : 'Protect cookie'}">${isProtected ? ICONS.lock : ICONS.unlock}</button>
          <button class="icon-btn danger" data-action="delete-one" title="Delete cookie">${ICONS.trash}</button>
        </div>
      </div>
      ${showInline ? `<div class="cookie-inline-value" title="${escapeHtml(cookie.value)}">${escapeHtml(cookie.value || '(empty)')}</div>` : ''}
      <div class="cookie-meta-row">
        <span class="cookie-domain-tag">${escapeHtml(cookie.domain)}${escapeHtml(cookie.path || '/')}</span>
        ${badges.join('')}
      </div>
    </div>
  `;

  if (isExpanded) {
    const expVal = cookie.session ? '' : toDatetimeLocalValue(cookie.expirationDate);
    const { canDecode, decodedLabel, html: decodedHtml } = buildDecodedPane(cookie.value, state.inspectorMode, { showJwtMeta: true });
    const activeTab = canDecode ? state.inspectorMode : 'raw';

    const editor = document.createElement('div');
    editor.className = 'cookie-editor';
    editor.innerHTML = `
      <div class="field">
        <div class="field-label">
          <span>Value</span>
          ${canDecode ? `
            <div class="inspector-tabs">
              <button type="button" class="inspector-tab${activeTab === 'raw' ? ' active' : ''}" data-inspector="raw">Raw</button>
              <button type="button" class="inspector-tab${activeTab === 'decoded' ? ' active' : ''}" data-inspector="decoded">${escapeHtml(decodedLabel)}</button>
            </div>
          ` : ''}
        </div>
        <textarea class="field-textarea" data-field="value" data-pane="raw" ${activeTab === 'raw' ? '' : 'hidden'}>${escapeHtml(cookie.value)}</textarea>
        ${decodedHtml}
      </div>
      <div class="field-grid-2">
        <div class="field">
          <label class="field-label">Domain</label>
          <input class="field-input" data-field="domain" value="${escapeHtml(cookie.domain)}" />
        </div>
        <div class="field">
          <label class="field-label">Path</label>
          <input class="field-input" data-field="path" value="${escapeHtml(cookie.path || '/')}" />
        </div>
      </div>
      <div class="field">
        <div class="field-label">
          <span>Expiration</span>
          <div class="preset-row">
            <button type="button" class="preset-btn" data-preset="3600">+1h</button>
            <button type="button" class="preset-btn" data-preset="86400">+1d</button>
            <button type="button" class="preset-btn" data-preset="604800">+7d</button>
            <button type="button" class="preset-btn" data-preset="31536000">+1y</button>
          </div>
        </div>
        <input class="field-input" type="datetime-local" data-field="expiration" value="${escapeHtml(expVal)}" ${cookie.session ? 'disabled' : ''} />
      </div>
      <div class="field">
        <label class="field-label">SameSite</label>
        <select class="field-select" data-field="sameSite">
          <option value="unspecified" ${cookie.sameSite === 'unspecified' ? 'selected' : ''}>Unspecified</option>
          <option value="lax" ${cookie.sameSite === 'lax' ? 'selected' : ''}>Lax</option>
          <option value="strict" ${cookie.sameSite === 'strict' ? 'selected' : ''}>Strict</option>
          <option value="no_restriction" ${cookie.sameSite === 'no_restriction' ? 'selected' : ''}>None (requires Secure)</option>
        </select>
      </div>
      <div class="flags-row">
        <label class="checkbox-label"><input type="checkbox" data-field="hostOnly" ${cookie.hostOnly ? 'checked' : ''} /> HostOnly</label>
        <label class="checkbox-label"><input type="checkbox" data-field="session" ${cookie.session ? 'checked' : ''} /> Session</label>
        <label class="checkbox-label"><input type="checkbox" data-field="secure" ${cookie.secure ? 'checked' : ''} /> Secure</label>
        <label class="checkbox-label"><input type="checkbox" data-field="httpOnly" ${cookie.httpOnly ? 'checked' : ''} /> HttpOnly</label>
      </div>
      <div class="editor-actions">
        <div class="editor-actions-left">
          <button type="button" class="btn btn-sm btn-danger" data-action="block-one">Block</button>
        </div>
        <button type="button" class="btn btn-sm btn-primary" data-action="save-one">Save Changes</button>
      </div>
    `;

    editor.querySelectorAll('[data-inspector]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.inspector;
        state.inspectorMode = mode;
        editor.querySelectorAll('[data-inspector]').forEach((b) => b.classList.toggle('active', b.dataset.inspector === mode));
        editor.querySelectorAll('[data-pane]').forEach((pane) => { pane.hidden = pane.dataset.pane !== mode; });
      });
    });

    const sessionBox = editor.querySelector('[data-field="session"]');
    const expInput = editor.querySelector('[data-field="expiration"]');
    sessionBox.addEventListener('change', () => { expInput.disabled = sessionBox.checked; });

    editor.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sessionBox.checked = false;
        expInput.disabled = false;
        expInput.value = toDatetimeLocalValue(Math.floor(Date.now() / 1000) + Number(btn.dataset.preset));
      });
    });

    editor.querySelector('[data-action="save-one"]').addEventListener('click', async () => {
      const updated = {
        name: cookie.name,
        value: editor.querySelector('[data-field="value"]').value,
        domain: editor.querySelector('[data-field="domain"]').value.trim() || cookie.domain,
        path: editor.querySelector('[data-field="path"]').value.trim() || '/',
        sameSite: editor.querySelector('[data-field="sameSite"]').value,
        hostOnly: editor.querySelector('[data-field="hostOnly"]').checked,
        session: sessionBox.checked,
        secure: editor.querySelector('[data-field="secure"]').checked,
        httpOnly: editor.querySelector('[data-field="httpOnly"]').checked,
        storeId: cookie.storeId,
      };
      if (!updated.session) updated.expirationDate = fromDatetimeLocalValue(expInput.value);
      try {
        await suppressProtectionBriefly(key, 3000);
        const saved = await setCookie(updated, state.tab?.url);
        if (!saved) { showToast('Browser rejected cookie changes', 'error'); return; }
        if (isProtected) {
          await unprotectCookie(key);
          state.protectedMap = await protectCookie(saved);
        }
        state.expandedKey = cookieKey(saved);
        showToast(`Saved "${cookie.name}"`, 'success');
        await refreshCookies();
      } catch (err) {
        showToast(err.message || 'Failed to save cookie', 'error');
      }
    });

    editor.querySelector('[data-action="block-one"]').addEventListener('click', async () => {
      try {
        await addBlockedRule({ domain: normalizeDomain(cookie.domain), name: cookie.name, matchMode: 'exact', enabled: true });
        if (isProtected) state.protectedMap = await unprotectCookie(key);
        await suppressProtectionBriefly(key, 3000);
        await removeCookie(cookie);
        state.expandedKey = null;
        showToast(`Blocked & deleted "${cookie.name}"`, 'success');
        await refreshCookies();
      } catch (err) {
        showToast(err.message || 'Failed to block cookie', 'error');
      }
    });

    card.appendChild(editor);
  }

  card.querySelector('[data-action="select"]').addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.checked) state.selectedKeys.add(key);
    else state.selectedKeys.delete(key);
    updateBulkBar();
  });

  card.querySelector('[data-action="toggle"]').addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.closest('input')) return;
    if (isExpanded) state.expandedKey = null;
    else {
      state.expandedKey = key;
      state.inspectorMode = isJwt(cookie.value) ? 'decoded' : 'raw';
    }
    render();
  });

  card.querySelector('[data-action="toggle-pin"]').addEventListener('click', async (e) => {
    e.stopPropagation();
    state.pinnedKeys = await togglePinnedKey(key);
    showToast(state.pinnedKeys.includes(key) ? `Pinned "${cookie.name}"` : `Unpinned "${cookie.name}"`);
    render();
  });

  card.querySelector('[data-action="copy-one"]').addEventListener('click', (e) => {
    e.stopPropagation();
    copyText(toSingleHeader(cookie), `"${cookie.name}"`);
  });

  card.querySelector('[data-action="toggle-protect"]').addEventListener('click', async (e) => {
    e.stopPropagation();
    if (isProtected) {
      await suppressProtectionBriefly(key, 2000);
      state.protectedMap = await unprotectCookie(key);
      showToast(`Unlocked "${cookie.name}"`);
    } else {
      state.protectedMap = await protectCookie(cookie);
      showToast(`Protected "${cookie.name}"`, 'success');
    }
    render();
  });

  card.querySelector('[data-action="delete-one"]').addEventListener('click', async (e) => {
    e.stopPropagation();
    if (isProtected) { showToast('Unlock cookie before deleting', 'error'); return; }
    try {
      const snapshot = { ...cookie };
      await removeCookie(cookie);
      state.selectedKeys.delete(key);
      if (state.expandedKey === key) state.expandedKey = null;
      showToast(`Deleted "${cookie.name}"`, 'default', {
        label: 'Undo',
        onClick: async () => {
          await setCookie(snapshot, state.tab?.url);
          showToast(`Restored "${snapshot.name}"`, 'success');
          await refreshCookies();
        },
      });
      await refreshCookies();
    } catch (err) {
      showToast(err.message || 'Delete failed', 'error');
    }
  });

  return card;
}

function updateBulkBar() {
  const bar = document.getElementById('bulk-bar');
  const count = state.selectedKeys.size;
  bar.hidden = state.activeTabView !== 'cookies' || count === 0;
  document.getElementById('bulk-count').textContent = `${count} selected`;
}

function render() {
  const listEl = document.getElementById('cookie-list');
  const countEl = document.getElementById('cookie-count');
  const domainEl = document.getElementById('domain-label');
  const editable = isEditableUrl(state.tab?.url);

  if (editable) {
    try { domainEl.textContent = new URL(state.tab.url).hostname; } catch { domainEl.textContent = state.tab.url; }
  } else {
    domainEl.textContent = 'Restricted page';
  }

  // Toggle view chrome
  document.querySelectorAll('#view-tabs .view-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.view === state.activeTabView);
  });
  const isCookies = state.activeTabView === 'cookies';
  const isWs = state.activeTabView === 'localStorage' || state.activeTabView === 'sessionStorage';
  const isAct = state.activeTabView === 'activity';

  document.getElementById('filters-drawer').hidden = !isCookies || !state.filtersOpen;
  document.getElementById('btn-filters-toggle').hidden = !isCookies;
  document.getElementById('header-size-badge').hidden = !isCookies;
  const hasActiveFilter = state.activeFilter !== 'all' || state.scope !== 'site' || state.sortBy !== 'name';
  document.getElementById('btn-filters-toggle').classList.toggle('has-active', hasActiveFilter);
  document.getElementById('btn-filters-toggle').classList.toggle('active', state.filtersOpen);
  document.getElementById('quick-copy-bar').hidden = !isCookies;
  document.getElementById('bottom-toolbar').hidden = !isCookies;
  document.getElementById('ws-toolbar').hidden = !isWs;
  document.getElementById('activity-header').hidden = !isAct;
  document.getElementById('ws-label').textContent = state.activeTabView;
  updateBulkBar();

  listEl.innerHTML = '';

  if (isWs) {
    countEl.textContent = String(state.webStorageItems.length);
    renderWebStorage(listEl, { state, makeMatcher, copyText, showToast, render, refreshActiveView });
    return;
  }
  if (isAct) {
    countEl.textContent = String(state.activityLog.length);
    renderActivity(listEl, { state, showToast });
    return;
  }

  const filtered = getFilteredCookies();
  countEl.textContent = state.searchQuery || state.activeFilter !== 'all'
    ? `${filtered.length}/${state.cookies.length}`
    : String(state.cookies.length);

  // Header byte size indicator (4 KB warning, 8 KB danger)
  const sizeBytes = getHeaderByteSize(filtered);
  const sizeBadge = document.getElementById('header-size-badge');
  sizeBadge.textContent = formatBytes(sizeBytes);
  sizeBadge.className = 'size-badge' + (sizeBytes > 8192 ? ' danger' : sizeBytes > 4096 ? ' warn' : '');

  const hasCookies = filtered.length > 0;
  ['copy-header', 'copy-json', 'copy-netscape', 'copy-curl'].forEach((id) => {
    document.getElementById(id).disabled = !hasCookies;
  });
  document.getElementById('tool-add').disabled = !editable;
  document.getElementById('tool-delete-all').disabled = state.cookies.length === 0;
  document.getElementById('tool-block-all').disabled = !editable;
  document.getElementById('tool-import').disabled = !editable;
  document.getElementById('tool-export').disabled = state.cookies.length === 0;

  if (state.scope === 'site' && !editable) {
    listEl.innerHTML = `<div class="empty-state">${ICONS.cookie}<div class="empty-title">No cookies on this page</div><div class="empty-desc">Switch to an http:// or https:// website or toggle "All sites".</div></div>`;
    return;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">${ICONS.cookie}<div class="empty-title">${state.cookies.length === 0 ? 'No cookies stored' : 'No matching cookies'}</div><div class="empty-desc">${state.cookies.length === 0 ? 'Click + Add to create a cookie or Import to load cookies.' : 'Try clearing your search or changing the active filter.'}</div></div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const cookie of filtered) {
    frag.appendChild(renderCookieCard(cookie));
  }
  listEl.appendChild(frag);
}

async function refreshCookies() {
  state.tab = await getActiveTab();
  state.protectedMap = await getProtectedCookies();
  state.pinnedKeys = await getPinnedKeys();

  if (state.scope === 'all') {
    state.storeId = state.tab?.id ? await getStoreIdForTab(state.tab.id) : undefined;
    state.cookies = await chrome.cookies.getAll(state.storeId ? { storeId: state.storeId } : {});
  } else if (state.tab && isEditableUrl(state.tab.url)) {
    state.storeId = state.tab.id ? await getStoreIdForTab(state.tab.id) : undefined;
    state.cookies = await getCookiesForUrl(state.tab.url, state.storeId);
  } else {
    state.storeId = undefined;
    state.cookies = [];
  }
  render();
}

async function refreshActiveView() {
  if (state.activeTabView === 'cookies') {
    await refreshCookies();
    return;
  }
  state.tab = await getActiveTab();
  if (state.activeTabView === 'activity') {
    state.activityLog = await getActivityLog();
    render();
    return;
  }
  // localStorage / sessionStorage
  if (!state.tab || !isEditableUrl(state.tab.url)) {
    state.webStorageItems = [];
    state.webStorageError = null;
    render();
    return;
  }
  try {
    state.webStorageError = null;
    state.webStorageItems = await readWebStorage(state.tab.id, state.activeTabView);
  } catch (err) {
    state.webStorageItems = [];
    state.webStorageError = err.message || 'Permission denied';
  }
  render();
}

async function renderSnapshotsModal() {
  state.snapshots = await getSnapshots();
  const list = document.getElementById('snapshots-list');
  if (state.snapshots.length === 0) {
    list.innerHTML = `<div class="empty-table">No saved snapshots yet. Save the current cookies as a profile above.</div>`;
    return;
  }
  list.innerHTML = '';
  for (const snap of state.snapshots) {
    const card = document.createElement('div');
    card.className = 'snapshot-card';
    const isDiffOpen = state.diffSnapshotId === snap.id;
    let diffHtml = '';
    if (isDiffOpen) {
      const diff = diffSnapshots(state.cookies, snap.cookies);
      const rows = [
        ...diff.added.map((c) => `<div class="diff-row diff-add">+ ${escapeHtml(c.name)}</div>`),
        ...diff.changed.map((c) => `<div class="diff-row diff-chg">~ ${escapeHtml(c.name)}</div>`),
        ...diff.removed.map((c) => `<div class="diff-row diff-del">- ${escapeHtml(c.name)}</div>`),
      ];
      diffHtml = `<div class="diff-box">${rows.length ? rows.join('') : '<span class="snapshot-sub">No differences — identical to current cookies.</span>'}</div>`;
    }
    card.innerHTML = `
      <div class="snapshot-top">
        <div>
          <div class="snapshot-name">${escapeHtml(snap.name)}</div>
          <div class="snapshot-sub">${escapeHtml(snap.domain || 'site')} • ${snap.count} cookies • ${new Date(snap.createdAt).toLocaleDateString()}</div>
        </div>
        <div class="snapshot-actions">
          <button type="button" class="btn btn-sm" data-snap-diff="${escapeHtml(snap.id)}">${isDiffOpen ? 'Hide Diff' : 'Diff'}</button>
          <button type="button" class="btn btn-sm btn-primary" data-snap-restore="${escapeHtml(snap.id)}">Restore</button>
          <button type="button" class="btn btn-sm btn-danger" data-snap-del="${escapeHtml(snap.id)}">Delete</button>
        </div>
      </div>
      ${diffHtml}
    `;
    card.querySelector('[data-snap-diff]').addEventListener('click', () => {
      state.diffSnapshotId = isDiffOpen ? null : snap.id;
      renderSnapshotsModal();
    });
    card.querySelector('[data-snap-restore]').addEventListener('click', async () => {
      let ok = 0;
      let failed = 0;
      for (const c of snap.cookies) {
        try {
          const saved = await setCookie({ ...c, storeId: state.storeId }, state.tab?.url);
          if (saved) ok += 1;
          else failed += 1;
        } catch {
          failed += 1;
        }
      }
      closeModal('modal-snapshots');
      const suffix = failed > 0 ? ` (${failed} failed)` : '';
      showToast(`Restored "${snap.name}": ${ok} cookies${suffix}`, ok > 0 ? 'success' : 'error');
      await refreshCookies();
    });
    card.querySelector('[data-snap-del]').addEventListener('click', async () => {
      await deleteSnapshot(snap.id);
      if (state.diffSnapshotId === snap.id) state.diffSnapshotId = null;
      showToast(`Deleted "${snap.name}"`);
      await renderSnapshotsModal();
    });
    list.appendChild(card);
  }
}

function openModal(id) { document.getElementById(id).hidden = false; }
function closeModal(id) { document.getElementById(id).hidden = true; }

function updateExportPreview() {
  const cookies = getFilteredCookies().length > 0 ? getFilteredCookies() : state.cookies;
  document.getElementById('export-preview').value = formatByType(state.exportFormat, cookies, state.tab?.url || '');
  document.querySelectorAll('#export-tabs .tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.format === state.exportFormat);
  });
}

function updateImportPreview() {
  const raw = document.getElementById('import-textarea').value;
  const statusEl = document.getElementById('import-status');
  const submitBtn = document.getElementById('btn-import-submit');
  if (!raw.trim()) {
    statusEl.className = 'import-status';
    statusEl.textContent = 'Waiting for input...';
    submitBtn.disabled = true;
    return;
  }
  const parsed = detectAndParse(raw, state.tab?.url);
  if (parsed.cookies.length > 0) {
    statusEl.className = 'import-status ok';
    const warn = parsed.errors.length > 0 ? ` (${parsed.errors.length} skipped)` : '';
    statusEl.textContent = `Detected ${parsed.format.toUpperCase()} — ${parsed.cookies.length} cookie(s) ready${warn}.`;
    submitBtn.disabled = false;
  } else {
    statusEl.className = 'import-status err';
    statusEl.textContent = parsed.errors[0] || 'No valid cookies found.';
    submitBtn.disabled = true;
  }
}

function bindEvents() {
  // Primary view tabs
  document.getElementById('view-tabs').addEventListener('click', async (e) => {
    const btn = e.target.closest('.view-tab');
    if (!btn) return;
    state.activeTabView = btn.dataset.view;
    state.expandedKey = null;
    await refreshActiveView();
  });

  // Scope & sort
  document.getElementById('scope-toggle').addEventListener('click', async (e) => {
    const btn = e.target.closest('.scope-btn');
    if (!btn) return;
    state.scope = btn.dataset.scope;
    document.querySelectorAll('#scope-toggle .scope-btn').forEach((b) => b.classList.toggle('active', b === btn));
    state.selectedKeys.clear();
    await refreshCookies();
  });
  document.getElementById('sort-select').addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    render();
  });

  // Density cycle
  document.getElementById('btn-density').addEventListener('click', async () => {
    const order = ['comfort', 'compact', 'minimal', 'table'];
    const current = state.settings?.density || 'comfort';
    const next = order[(order.indexOf(current) + 1) % order.length];
    state.settings = await saveSettings({ density: next });
    applyDensity(next);
    showToast(`Density: ${next[0].toUpperCase() + next.slice(1)}`);
  });

  // Regex search toggle
  const regexBtn = document.getElementById('btn-regex');
  regexBtn.addEventListener('click', () => {
    state.regexMode = !state.regexMode;
    regexBtn.classList.toggle('active', state.regexMode);
    showToast(state.regexMode ? 'Regex search enabled' : 'Plain search');
    render();
  });

  // Filters drawer toggle
  document.getElementById('btn-filters-toggle').addEventListener('click', () => {
    state.filtersOpen = !state.filtersOpen;
    render();
  });

  // Header buttons
  document.getElementById('btn-snapshots').addEventListener('click', async () => {
    state.diffSnapshotId = null;
    document.getElementById('snap-name').value = '';
    await renderSnapshotsModal();
    openModal('modal-snapshots');
  });

  const maskBtn = document.getElementById('btn-mask');
  maskBtn.addEventListener('click', () => {
    state.valuesMasked = !state.valuesMasked;
    document.body.classList.toggle('values-masked', state.valuesMasked);
    maskBtn.classList.toggle('active', state.valuesMasked);
    maskBtn.innerHTML = state.valuesMasked ? ICONS.eyeOff : ICONS.eye;
    showToast(state.valuesMasked ? 'Values masked (hover to peek)' : 'Values visible');
  });

  document.getElementById('btn-theme').addEventListener('click', async () => {
    const order = ['system', 'dark', 'light'];
    const current = state.settings?.theme || 'system';
    const next = order[(order.indexOf(current) + 1) % order.length];
    state.settings = await saveSettings({ theme: next });
    applyTheme(next);
    showToast(`Theme: ${next[0].toUpperCase() + next.slice(1)}`);
  });

  document.getElementById('btn-sidepanel').addEventListener('click', async () => {
    try {
      const win = await chrome.windows.getCurrent();
      await chrome.sidePanel.open({ windowId: win.id });
      window.close();
    } catch {
      showToast('Side panel is unavailable here', 'error');
    }
  });

  document.getElementById('btn-options').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Search with 120ms debounce (keeps Regex & 500+ storage lists smooth)
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    searchClear.hidden = !state.searchQuery;
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      render();
    }, 120);
  });
  searchClear.addEventListener('click', () => {
    if (searchTimer) clearTimeout(searchTimer);
    state.searchQuery = '';
    searchInput.value = '';
    searchClear.hidden = true;
    render();
    searchInput.focus();
  });

  // Filter chips
  document.getElementById('filter-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.activeFilter = btn.dataset.filter;
    document.querySelectorAll('#filter-chips .chip').forEach((c) => c.classList.toggle('active', c === btn));
    render();
  });

  // Quick copy strip
  document.getElementById('copy-header').addEventListener('click', () => copyText(toHeaderString(getFilteredCookies()), 'Cookie Header'));
  document.getElementById('copy-json').addEventListener('click', () => copyText(toJson(getFilteredCookies(), true), 'JSON'));
  document.getElementById('copy-netscape').addEventListener('click', () => copyText(toNetscape(getFilteredCookies()), 'Netscape'));
  document.getElementById('copy-curl').addEventListener('click', () => copyText(toCurl(state.tab?.url, getFilteredCookies()), 'cURL'));

  // Bulk actions
  const getSelectedCookies = () => state.cookies.filter((c) => state.selectedKeys.has(cookieKey(c)));
  document.getElementById('bulk-copy').addEventListener('click', () => {
    copyText(toJson(getSelectedCookies(), true), `${state.selectedKeys.size} selected`);
  });
  document.getElementById('bulk-protect').addEventListener('click', async () => {
    for (const c of getSelectedCookies()) {
      state.protectedMap = await protectCookie(c);
    }
    showToast(`Protected ${state.selectedKeys.size} cookie(s)`, 'success');
    state.selectedKeys.clear();
    render();
  });
  document.getElementById('bulk-delete').addEventListener('click', async () => {
    const selected = getSelectedCookies();
    const backup = selected
      .filter((c) => !(cookieKey(c) in state.protectedMap))
      .map((c) => ({ ...c }));
    const { deleted, skippedProtected } = await deleteAllCookies(selected, state.protectedMap);
    state.selectedKeys.clear();
    const msg = skippedProtected ? `Deleted ${deleted} (kept ${skippedProtected} protected)` : `Deleted ${deleted}`;
    showToast(msg, 'success', backup.length > 0 ? {
      label: 'Undo',
      onClick: async () => {
        for (const c of backup) { try { await setCookie(c, state.tab?.url); } catch { /* ignore */ } }
        showToast(`Restored ${backup.length} cookie(s)`, 'success');
        await refreshCookies();
      },
    } : null);
    await refreshCookies();
  });
  document.getElementById('bulk-clear').addEventListener('click', () => {
    state.selectedKeys.clear();
    render();
  });

  // Web Storage toolbar
  document.getElementById('ws-export').addEventListener('click', () => {
    const obj = {};
    for (const it of state.webStorageItems) obj[it.key] = it.value;
    copyText(JSON.stringify(obj, null, 2), `${state.activeTabView} JSON`);
  });
  document.getElementById('ws-import').addEventListener('click', async () => {
    if (!state.tab || !isEditableUrl(state.tab.url)) return;
    const raw = window.prompt(`Paste JSON object to import into ${state.activeTabView}:`);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Expected a JSON object { "key": "value" }');
      }
      let count = 0;
      for (const [k, v] of Object.entries(parsed)) {
        await setWebStorageItem(state.tab.id, state.activeTabView, k, typeof v === 'string' ? v : JSON.stringify(v));
        count += 1;
      }
      showToast(`Imported ${count} item(s)`, 'success');
      await refreshActiveView();
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 'error');
    }
  });
  document.getElementById('ws-add').addEventListener('click', () => {
    document.getElementById('ws-key').value = '';
    document.getElementById('ws-value').value = '';
    document.getElementById('modal-ws-title').textContent = `Add to ${state.activeTabView}`;
    openModal('modal-ws');
    document.getElementById('ws-key').focus();
  });
  document.getElementById('ws-clear').addEventListener('click', async () => {
    if (!window.confirm(`Clear all ${state.activeTabView} items on this site?`)) return;
    await clearWebStorage(state.tab.id, state.activeTabView);
    showToast(`Cleared ${state.activeTabView}`, 'success');
    await refreshActiveView();
  });
  document.getElementById('form-ws-item').addEventListener('submit', async (e) => {
    e.preventDefault();
    const k = document.getElementById('ws-key').value;
    const v = document.getElementById('ws-value').value;
    await setWebStorageItem(state.tab.id, state.activeTabView, k, v);
    closeModal('modal-ws');
    showToast(`Saved "${k}"`, 'success');
    await refreshActiveView();
  });

  // Activity clear
  document.getElementById('activity-clear').addEventListener('click', async () => {
    await clearActivityLog();
    state.activityLog = [];
    render();
    showToast('Activity log cleared');
  });

  // Snapshots save
  document.getElementById('form-save-snapshot').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('snap-name').value.trim();
    if (!name) return;
    const domain = state.tab?.url && isEditableUrl(state.tab.url) ? new URL(state.tab.url).hostname : 'cookies';
    await saveSnapshot({ name, domain, cookies: state.cookies });
    document.getElementById('snap-name').value = '';
    showToast(`Saved snapshot "${name}"`, 'success');
    await renderSnapshotsModal();
  });

  // Copy cookies to another domain (always scoped to active tab, never all browser cookies)
  document.getElementById('form-copy-domain').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.tab || !isEditableUrl(state.tab.url)) {
      showToast('Switch to an http(s) tab first', 'error');
      return;
    }
    const rawTarget = document.getElementById('target-domain').value.trim();
    if (!rawTarget) return;
    const targetDomain = rawTarget.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    const isLocal = targetDomain.startsWith('localhost') || targetDomain.startsWith('127.');
    const fallbackUrl = `${isLocal ? 'http' : 'https'}://${targetDomain}/`;
    const domainOnly = targetDomain.split(':')[0];
    const sourceCookies = await getCookiesForUrl(state.tab.url, state.storeId);
    let copied = 0;
    let failed = 0;
    for (const c of sourceCookies) {
      try {
        const res = await setCookie({
          name: c.name,
          value: c.value,
          domain: domainOnly,
          path: c.path || '/',
          secure: isLocal ? false : Boolean(c.secure),
          httpOnly: Boolean(c.httpOnly),
          sameSite: c.sameSite,
          hostOnly: true,
          session: c.session,
          expirationDate: c.expirationDate,
          storeId: state.storeId,
        }, fallbackUrl);
        if (res) copied += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
    document.getElementById('target-domain').value = '';
    const suffix = failed > 0 ? ` (${failed} failed)` : '';
    showToast(`Copied ${copied} cookie(s) to ${targetDomain}${suffix}`, copied > 0 ? 'success' : 'error');
  });

  // Bottom toolbar
  document.getElementById('tool-add').addEventListener('click', () => {
    const host = state.tab?.url && isEditableUrl(state.tab.url) ? new URL(state.tab.url).hostname : '';
    const isHttps = state.tab?.url?.startsWith('https://') || false;
    document.getElementById('add-name').value = '';
    document.getElementById('add-value').value = '';
    document.getElementById('add-domain').value = host;
    document.getElementById('add-path').value = '/';
    document.getElementById('add-exp').value = toDatetimeLocalValue(Math.floor(Date.now() / 1000) + 86400 * 30);
    document.getElementById('add-exp').disabled = false;
    document.getElementById('add-session').checked = false;
    document.getElementById('add-hostonly').checked = true;
    document.getElementById('add-secure').checked = isHttps;
    document.getElementById('add-httponly').checked = false;
    document.getElementById('add-samesite').value = 'unspecified';
    openModal('modal-add');
    document.getElementById('add-name').focus();
  });

  document.getElementById('tool-delete-all').addEventListener('click', async () => {
    if (state.settings?.confirmDeleteAll && !window.confirm('Delete all non-protected cookies?')) return;
    const backup = state.cookies.filter((c) => !(cookieKey(c) in state.protectedMap)).map((c) => ({ ...c }));
    const { deleted, skippedProtected } = await deleteAllCookies(state.cookies, state.protectedMap);
    state.selectedKeys.clear();
    state.expandedKey = null;
    const msg = skippedProtected > 0 ? `Deleted ${deleted} (kept ${skippedProtected} protected)` : `Deleted ${deleted} cookie(s)`;
    showToast(msg, 'success', backup.length > 0 ? {
      label: 'Undo',
      onClick: async () => {
        for (const c of backup) { try { await setCookie(c, state.tab?.url); } catch { /* ignore */ } }
        showToast(`Restored ${backup.length} cookie(s)`, 'success');
        await refreshCookies();
      },
    } : null);
    await refreshCookies();
  });

  document.getElementById('tool-block-all').addEventListener('click', async () => {
    if (!isEditableUrl(state.tab?.url)) return;
    const host = new URL(state.tab.url).hostname;
    if (!window.confirm(`Block all future cookies for "${host}" and delete current non-protected cookies?`)) return;
    await addBlockedRule({ domain: normalizeDomain(host), name: '', matchMode: 'wildcard', enabled: true });
    const { deleted } = await deleteAllCookies(state.cookies, state.protectedMap);
    state.expandedKey = null;
    showToast(`Blocked "${host}" & deleted ${deleted}`, 'success');
    await refreshCookies();
  });

  document.getElementById('tool-refresh').addEventListener('click', async () => {
    await refreshActiveView();
    showToast('Refreshed');
  });

  document.getElementById('tool-import').addEventListener('click', () => {
    document.getElementById('import-textarea').value = '';
    updateImportPreview();
    openModal('modal-import');
    document.getElementById('import-textarea').focus();
  });

  document.getElementById('tool-export').addEventListener('click', () => {
    state.exportFormat = state.settings?.defaultExportFormat || 'json';
    updateExportPreview();
    openModal('modal-export');
  });

  // Modals close
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.hidden = true; });
  });

  // Add Cookie form
  const addSession = document.getElementById('add-session');
  const addExp = document.getElementById('add-exp');
  addSession.addEventListener('change', () => { addExp.disabled = addSession.checked; });
  document.querySelectorAll('[data-add-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      addSession.checked = false;
      addExp.disabled = false;
      addExp.value = toDatetimeLocalValue(Math.floor(Date.now() / 1000) + Number(btn.dataset.addPreset));
    });
  });
  document.getElementById('form-add-cookie').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = {
      name: document.getElementById('add-name').value.trim(),
      value: document.getElementById('add-value').value,
      domain: document.getElementById('add-domain').value.trim(),
      path: document.getElementById('add-path').value.trim() || '/',
      sameSite: document.getElementById('add-samesite').value,
      hostOnly: document.getElementById('add-hostonly').checked,
      session: addSession.checked,
      secure: document.getElementById('add-secure').checked,
      httpOnly: document.getElementById('add-httponly').checked,
      storeId: state.storeId,
    };
    if (!input.session) input.expirationDate = fromDatetimeLocalValue(addExp.value);
    try {
      const created = await setCookie(input, state.tab?.url);
      if (!created) { showToast('Browser rejected cookie', 'error'); return; }
      closeModal('modal-add');
      showToast(`Created "${input.name}"`, 'success');
      await refreshCookies();
    } catch (err) {
      showToast(err.message || 'Failed to create cookie', 'error');
    }
  });

  // Import modal
  document.getElementById('import-textarea').addEventListener('input', updateImportPreview);
  document.getElementById('btn-import-file').addEventListener('click', () => document.getElementById('import-file-input').click());
  document.getElementById('import-file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    document.getElementById('import-textarea').value = await file.text();
    updateImportPreview();
    e.target.value = '';
  });
  document.getElementById('btn-import-submit').addEventListener('click', async () => {
    const { cookies } = detectAndParse(document.getElementById('import-textarea').value, state.tab?.url);
    let imported = 0; let failed = 0;
    for (const c of cookies) {
      try {
        const res = await setCookie({ ...c, storeId: state.storeId }, state.tab?.url);
        if (res) imported += 1; else failed += 1;
      } catch { failed += 1; }
    }
    closeModal('modal-import');
    showToast(`Imported ${imported}${failed ? ` (${failed} failed)` : ''}`, imported > 0 ? 'success' : 'error');
    await refreshCookies();
  });

  // Export modal
  document.getElementById('export-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;
    state.exportFormat = btn.dataset.format;
    updateExportPreview();
  });
  document.getElementById('btn-export-copy').addEventListener('click', () => {
    copyText(document.getElementById('export-preview').value, state.exportFormat.toUpperCase());
  });
  document.getElementById('btn-export-download').addEventListener('click', () => {
    const content = document.getElementById('export-preview').value;
    const ext = getExportExtension(state.exportFormat);
    const host = state.tab?.url && isEditableUrl(state.tab.url)
      ? new URL(state.tab.url).hostname.replace(/[^a-z0-9.-]/gi, '_')
      : 'cookies';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cookies-${host}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded cookies-${host}.${ext}`, 'success');
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (e.key === '/' && !isTyping && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      searchInput.focus();
      return;
    }
    if (e.key === 'Escape') {
      const openModalEl = document.querySelector('.modal-backdrop:not([hidden])');
      if (openModalEl) openModalEl.hidden = true;
      else if (state.expandedKey) { state.expandedKey = null; render(); }
    }
  });

  // Drag-to-resize popup handle (bottom-left corner; double-click resets)
  const resizeHandle = document.getElementById('resize-handle');
  if (resizeHandle && state.surface === 'popup') {
    resizeHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      resizeHandle.setPointerCapture(e.pointerId);
      const startX = e.clientX;
      const startY = e.clientY;
      const startW = document.body.getBoundingClientRect().width;
      const startH = document.body.getBoundingClientRect().height;
      let lastW = startW;
      let lastH = startH;

      const onMove = (moveEvent) => {
        // Popup is anchored top-right, so dragging left widens it
        const { width, height } = clampPopupSize(
          startW + (startX - moveEvent.clientX),
          startH + (moveEvent.clientY - startY)
        );
        lastW = width;
        lastH = height;
        document.body.style.width = `${width}px`;
        document.body.style.height = `${height}px`;
      };

      const onUp = async () => {
        resizeHandle.removeEventListener('pointermove', onMove);
        resizeHandle.removeEventListener('pointerup', onUp);
        resizeHandle.removeEventListener('pointercancel', onUp);
        state.settings = await saveSettings({ popupWidth: lastW, popupHeight: lastH });
      };

      resizeHandle.addEventListener('pointermove', onMove);
      resizeHandle.addEventListener('pointerup', onUp);
      resizeHandle.addEventListener('pointercancel', onUp);
    });

    resizeHandle.addEventListener('dblclick', async () => {
      state.settings = await saveSettings({ popupWidth: 430, popupHeight: 590 });
      applyPopupSize(state.settings);
      showToast('Popup size reset (430×590)');
    });
  }

  // Side panel live tab tracking
  if (state.surface === 'sidepanel') {
    chrome.tabs.onActivated.addListener(async () => {
      if (state.settings?.autoRefreshSidePanel) {
        state.expandedKey = null;
        await refreshActiveView();
      }
    });
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (state.settings?.autoRefreshSidePanel && tab.active && (changeInfo.status === 'complete' || changeInfo.url)) {
        await refreshActiveView();
      }
    });
  }

  // Live storage sync
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area === 'local') {
      if (changes.settings) {
        state.settings = await getSettings();
        applyTheme(state.settings.theme);
        applyDensity(state.settings.density);
        applyPopupSize(state.settings);
        applyLanguage();
        render();
      }
      if (changes.protectedCookies) {
        state.protectedMap = await getProtectedCookies();
        render();
      }
    }
    if (area === 'session' && changes.activityLog && state.activeTabView === 'activity') {
      state.activityLog = await getActivityLog();
      render();
    }
  });
}

async function init() {
  buildShell();
  state.settings = await getSettings();
  applyTheme(state.settings.theme);
  applyDensity(state.settings.density);
  applyPopupSize(state.settings);
  applyLanguage();
  bindEvents();
  await refreshCookies();
}

init();
