/**
 * CookieVault Options & Rules Console Controller.
 */

import {
  addBlockedRule,
  clearBlockedRules,
  clearProtectedCookies,
  exportRulesBackup,
  getBlockedRules,
  getProtectedCookies,
  getSettings,
  importRulesBackup,
  removeBlockedRule,
  saveSettings,
  suppressProtectionBriefly,
  toggleBlockedRule,
  unprotectCookie,
} from '../lib/storage.js';
import { applyTheme, clampPopupSize, escapeHtml, showToast } from '../lib/ui/dom.js';
import { t } from '../lib/i18n.js';

function applyOptionsLanguage(lang) {
  const setText = (sel, key) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = t(lang, key);
  };
  setText('.options-brand p', 'opt_subtitle');
  setText('[data-panel="protected"] span:first-child', 'opt_nav_protected');
  setText('[data-panel="blocked"] span:first-child', 'opt_nav_blocked');
  setText('[data-panel="preferences"] span:first-child', 'opt_nav_preferences');
  setText('[data-panel="backup"] span:first-child', 'opt_nav_backup');
  setText('#panel-protected .panel-title', 'opt_nav_protected');
  setText('#panel-protected .panel-desc', 'opt_protected_desc');
  setText('#btn-clear-protected', 'btn_clear_all');
  setText('#panel-blocked .panel-title', 'opt_nav_blocked');
  setText('#panel-blocked .panel-desc', 'opt_blocked_desc');
  setText('#btn-clear-blocked', 'btn_clear_all');
  setText('#panel-preferences .panel-title', 'opt_nav_preferences');
  setText('#panel-preferences .panel-desc', 'opt_pref_desc');
  setText('#btn-apply-size', 'btn_apply');
  setText('#btn-reset-size', 'btn_reset');
  setText('#panel-backup .panel-title', 'opt_nav_backup');
  setText('#panel-backup .panel-desc', 'opt_backup_desc');
  setText('#btn-backup-export', 'opt_backup_export');
  setText('#btn-backup-import', 'opt_backup_import');
}

function switchPanel(name) {
  document.querySelectorAll('#options-nav .nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.panel === name);
  });
  document.querySelectorAll('main .panel').forEach((panel) => {
    panel.hidden = panel.id !== `panel-${name}`;
  });
}

async function renderProtected() {
  const map = await getProtectedCookies();
  const entries = Object.entries(map);
  document.getElementById('badge-protected').textContent = String(entries.length);
  const container = document.getElementById('protected-container');

  if (entries.length === 0) {
    container.innerHTML = `<div class="empty-table">No protected cookies yet. Click the lock icon on any cookie in the popup or side panel to protect it.</div>`;
    return;
  }

  const rows = entries
    .map(
      ([key, c]) => `
      <tr>
        <td class="mono">${escapeHtml(c.name)}</td>
        <td>${escapeHtml(c.domain)}${escapeHtml(c.path || '/')}</td>
        <td class="mono truncate" title="${escapeHtml(c.value)}">${escapeHtml(c.value || '(empty)')}</td>
        <td style="text-align:right;">
          <button class="btn btn-sm btn-danger" data-unprotect="${escapeHtml(key)}">Unlock</button>
        </td>
      </tr>`
    )
    .join('');

  container.innerHTML = `
    <table class="data-table">
      <thead>
        <tr><th>Name</th><th>Domain / Path</th><th>Protected Value</th><th style="text-align:right;">Action</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  container.querySelectorAll('[data-unprotect]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.unprotect;
      await suppressProtectionBriefly(key, 2000);
      await unprotectCookie(key);
      showToast('Cookie unlocked');
      await renderProtected();
    });
  });
}

async function renderBlocked() {
  const rules = await getBlockedRules();
  document.getElementById('badge-blocked').textContent = String(rules.length);
  const container = document.getElementById('blocked-container');

  if (rules.length === 0) {
    container.innerHTML = `<div class="empty-table">No block rules configured. Add a rule above or click Block on any cookie in the popup.</div>`;
    return;
  }

  const rows = rules
    .map(
      (r) => `
      <tr>
        <td>
          <label class="switch" title="${r.enabled ? 'Disable rule' : 'Enable rule'}">
            <input type="checkbox" data-toggle-rule="${escapeHtml(r.id)}" ${r.enabled ? 'checked' : ''} />
            <span class="slider"></span>
          </label>
        </td>
        <td class="mono">${escapeHtml(r.domain || '*')}</td>
        <td class="mono">${escapeHtml(r.name || '(all cookies)')}</td>
        <td><span class="badge">${escapeHtml(r.matchMode || 'exact')}</span></td>
        <td style="text-align:right;">
          <button class="btn btn-sm btn-danger" data-delete-rule="${escapeHtml(r.id)}">Remove</button>
        </td>
      </tr>`
    )
    .join('');

  container.innerHTML = `
    <table class="data-table">
      <thead>
        <tr><th>Active</th><th>Domain</th><th>Name / Pattern</th><th>Mode</th><th style="text-align:right;">Action</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  container.querySelectorAll('[data-toggle-rule]').forEach((input) => {
    input.addEventListener('change', async () => {
      await toggleBlockedRule(input.dataset.toggleRule, input.checked);
      showToast(input.checked ? 'Rule enabled' : 'Rule disabled');
    });
  });

  container.querySelectorAll('[data-delete-rule]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await removeBlockedRule(btn.dataset.deleteRule);
      showToast('Rule removed');
      await renderBlocked();
    });
  });
}

function syncDensityCards(density) {
  const active = density || 'comfort';
  document.querySelectorAll('#density-picker .picker-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.density === active);
  });
}

function syncSizeCards(w, h) {
  const sig = `${w}x${h}`;
  document.querySelectorAll('#size-picker .picker-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.size === sig);
  });
  document.getElementById('pref-width').value = w;
  document.getElementById('pref-height').value = h;
}

async function loadPreferences() {
  const s = await getSettings();
  applyTheme(s.theme);
  applyOptionsLanguage(s.language || 'en');
  document.getElementById('pref-theme').value = s.theme;
  document.getElementById('pref-lang').value = s.language || 'en';
  syncDensityCards(s.density || 'comfort');
  syncSizeCards(s.popupWidth || 430, s.popupHeight || 590);
  document.getElementById('pref-export').value = s.defaultExportFormat;
  document.getElementById('pref-badge').checked = Boolean(s.showBadge);
  document.getElementById('pref-inline').checked = Boolean(s.showValuesInline);
  document.getElementById('pref-confirm').checked = Boolean(s.confirmDeleteAll);
  document.getElementById('pref-autorefresh').checked = Boolean(s.autoRefreshSidePanel);
}

function bindEvents() {
  document.getElementById('options-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (!btn) return;
    switchPanel(btn.dataset.panel);
  });

  document.getElementById('btn-clear-protected').addEventListener('click', async () => {
    if (!window.confirm('Unlock and clear all protected cookies?')) return;
    await clearProtectedCookies();
    showToast('Cleared all protected cookies');
    await renderProtected();
  });

  document.getElementById('btn-clear-blocked').addEventListener('click', async () => {
    if (!window.confirm('Remove all block rules?')) return;
    await clearBlockedRules();
    showToast('Cleared all block rules');
    await renderBlocked();
  });

  document.getElementById('form-add-rule').addEventListener('submit', async (e) => {
    e.preventDefault();
    const domain = document.getElementById('rule-domain').value.trim();
    const name = document.getElementById('rule-name').value.trim();
    const matchMode = document.getElementById('rule-mode').value;
    if (!domain) return;

    await addBlockedRule({ domain, name, matchMode, enabled: true });
    document.getElementById('rule-domain').value = '';
    document.getElementById('rule-name').value = '';
    showToast('Block rule added', 'success');
    await renderBlocked();
  });

  // Preferences auto-save
  document.getElementById('pref-theme').addEventListener('change', async (e) => {
    const theme = e.target.value;
    await saveSettings({ theme });
    applyTheme(theme);
    showToast(`Theme set to ${theme}`);
  });
  document.getElementById('density-picker').addEventListener('click', async (e) => {
    const card = e.target.closest('.picker-card');
    if (!card) return;
    const density = card.dataset.density;
    await saveSettings({ density });
    syncDensityCards(density);
    showToast(`Density set to ${density}`);
  });
  document.getElementById('size-picker').addEventListener('click', async (e) => {
    const card = e.target.closest('.picker-card');
    if (!card) return;
    const [w, h] = card.dataset.size.split('x').map(Number);
    const { width, height } = clampPopupSize(w, h);
    const next = { popupWidth: width, popupHeight: height };
    await saveSettings(next);
    syncSizeCards(next.popupWidth, next.popupHeight);
    showToast(`Popup size set to ${next.popupWidth}×${next.popupHeight}`);
  });
  document.getElementById('btn-apply-size').addEventListener('click', async () => {
    const { width, height } = clampPopupSize(
      document.getElementById('pref-width').value,
      document.getElementById('pref-height').value
    );
    const next = { popupWidth: width, popupHeight: height };
    await saveSettings(next);
    syncSizeCards(next.popupWidth, next.popupHeight);
    showToast(`Popup size set to ${next.popupWidth}×${next.popupHeight}`);
  });
  document.getElementById('btn-reset-size').addEventListener('click', async () => {
    await saveSettings({ popupWidth: 430, popupHeight: 590 });
    syncSizeCards(430, 590);
    showToast('Popup size reset to 430×590');
  });
  document.getElementById('pref-lang').addEventListener('change', async (e) => {
    const lang = e.target.value;
    await saveSettings({ language: lang });
    applyOptionsLanguage(lang);
    showToast(lang === 'ru' ? 'Язык: Русский' : 'Language: English');
  });
  document.getElementById('pref-export').addEventListener('change', async (e) => {
    await saveSettings({ defaultExportFormat: e.target.value });
    showToast('Default export format saved');
  });
  document.getElementById('pref-badge').addEventListener('change', async (e) => {
    await saveSettings({ showBadge: e.target.checked });
    showToast('Preference saved');
  });
  document.getElementById('pref-inline').addEventListener('change', async (e) => {
    await saveSettings({ showValuesInline: e.target.checked });
    showToast('Preference saved');
  });
  document.getElementById('pref-confirm').addEventListener('change', async (e) => {
    await saveSettings({ confirmDeleteAll: e.target.checked });
    showToast('Preference saved');
  });
  document.getElementById('pref-autorefresh').addEventListener('change', async (e) => {
    await saveSettings({ autoRefreshSidePanel: e.target.checked });
    showToast('Preference saved');
  });

  // Backup & Restore
  document.getElementById('btn-backup-export').addEventListener('click', async () => {
    const data = await exportRulesBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cookievault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    document.getElementById('backup-status').className = 'import-status ok';
    document.getElementById('backup-status').textContent = 'Backup downloaded successfully.';
  });

  document.getElementById('btn-backup-import').addEventListener('click', () => {
    document.getElementById('backup-file-input').click();
  });

  document.getElementById('backup-file-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const status = document.getElementById('backup-status');
    try {
      const parsed = JSON.parse(await file.text());
      const res = await importRulesBackup(parsed, { merge: true });
      status.className = 'import-status ok';
      status.textContent = `Restored backup (${res.protectedCount} protected, ${res.blockedCount} block rules, ${res.snapshotCount} snapshots).`;
      showToast('Backup restored', 'success');
      await Promise.all([renderProtected(), renderBlocked(), loadPreferences()]);
    } catch (err) {
      status.className = 'import-status err';
      status.textContent = `Restore failed: ${err.message}`;
      showToast('Restore failed', 'error');
    }
    e.target.value = '';
  });

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    if (changes.protectedCookies) await renderProtected();
    if (changes.blockedRules) await renderBlocked();
    if (changes.settings) await loadPreferences();
  });
}

async function init() {
  bindEvents();
  await Promise.all([renderProtected(), renderBlocked(), loadPreferences()]);
}

init();
