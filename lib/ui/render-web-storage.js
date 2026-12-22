/**
 * localStorage & sessionStorage view renderer with expandable Raw/Decoded & JSON Format/Minify editor.
 */

import { isEditableUrl } from '../cookies.js';
import { togglePinnedKey } from '../storage.js';
import { removeWebStorageItem, setWebStorageItem } from '../web-storage.js';
import { buildDecodedPane, escapeHtml, formatBytes, textEncoder } from './dom.js';
import { ICONS } from './icons.js';

export function renderWebStorage(listEl, { state, makeMatcher, copyText, showToast, render, refreshActiveView }) {
  const editable = isEditableUrl(state.tab?.url);
  if (!editable) {
    listEl.innerHTML = `<div class="empty-state">${ICONS.cookie}<div class="empty-title">Unavailable on this page</div><div class="empty-desc">Switch to an http:// or https:// website.</div></div>`;
    return;
  }
  if (state.webStorageError) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-title">Cannot access storage</div><div class="empty-desc">${escapeHtml(state.webStorageError)}</div></div>`;
    return;
  }
  const match = makeMatcher(state.searchQuery);
  const pinnedSet = new Set(state.pinnedKeys);
  const items = state.webStorageItems
    .filter((it) => match(it.key) || match(it.value))
    .sort((a, b) => {
      const ap = pinnedSet.has(`ws:${state.activeTabView}:${a.key}`) ? 0 : 1;
      const bp = pinnedSet.has(`ws:${state.activeTabView}:${b.key}`) ? 0 : 1;
      return ap - bp;
    });
  if (items.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-title">Empty ${escapeHtml(state.activeTabView)}</div><div class="empty-desc">Click + Add to store a key/value pair.</div></div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of items) {
    const itemKey = `ws:${state.activeTabView}:${item.key}`;
    const isPinned = pinnedSet.has(itemKey);
    const isExpanded = state.expandedKey === itemKey;
    const card = document.createElement('div');
    card.className = `cookie-card${isExpanded ? ' expanded' : ''}`;
    card.innerHTML = `
      <div class="cookie-summary" data-ws-toggle>
        <div class="cookie-top-row">
          <div class="cookie-title-wrap">
            <span class="chevron">${ICONS.chevron}</span>
            <span class="cookie-name" title="${escapeHtml(item.key)}">${escapeHtml(item.key)}</span>
          </div>
          <div class="cookie-row-actions">
            <button class="icon-btn pin${isPinned ? ' active' : ''}" data-ws-pin title="${isPinned ? 'Unpin' : 'Pin to top'}">${isPinned ? ICONS.starFilled : ICONS.star}</button>
            <button class="icon-btn" data-ws-copy title="Copy value">${ICONS.copy}</button>
            <button class="icon-btn danger" data-ws-del title="Delete">${ICONS.trash}</button>
          </div>
        </div>
        <div class="cookie-inline-value" title="${escapeHtml(item.value)}">${escapeHtml(item.value || '(empty)')}</div>
      </div>
    `;

    if (isExpanded) {
      const { canDecode, decodedLabel, html: decodedHtml } = buildDecodedPane(item.value, state.inspectorMode, { showJwtMeta: false });
      const activeTab = canDecode ? state.inspectorMode : 'raw';

      const editor = document.createElement('div');
      editor.className = 'cookie-editor';
      editor.innerHTML = `
        <div class="field">
          <label class="field-label">Key</label>
          <input class="field-input" data-ws-field="key" value="${escapeHtml(item.key)}" />
        </div>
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
          <textarea class="field-textarea" data-ws-field="value" data-pane="raw" ${activeTab === 'raw' ? '' : 'hidden'}>${escapeHtml(item.value)}</textarea>
          ${decodedHtml}
        </div>
        <div class="editor-actions">
          <div class="json-actions">
            <button type="button" class="preset-btn" data-ws-format title="Pretty-print JSON">Format</button>
            <button type="button" class="preset-btn" data-ws-minify title="Minify JSON">Minify</button>
            <span class="snapshot-sub" style="margin-left:4px;">${formatBytes(textEncoder.encode(item.value).length)}</span>
          </div>
          <button type="button" class="btn btn-sm btn-primary" data-ws-save>Save Changes</button>
        </div>
      `;

      const wsValEl = editor.querySelector('[data-ws-field="value"]');
      editor.querySelector('[data-ws-format]').addEventListener('click', () => {
        try {
          wsValEl.value = JSON.stringify(JSON.parse(wsValEl.value), null, 2);
          state.inspectorMode = 'raw';
          editor.querySelectorAll('[data-pane]').forEach((pane) => { pane.hidden = pane.dataset.pane !== 'raw'; });
          showToast('JSON formatted', 'success');
        } catch (err) {
          showToast(`Invalid JSON: ${err.message}`, 'error');
        }
      });
      editor.querySelector('[data-ws-minify]').addEventListener('click', () => {
        try {
          wsValEl.value = JSON.stringify(JSON.parse(wsValEl.value));
          showToast('JSON minified', 'success');
        } catch (err) {
          showToast(`Invalid JSON: ${err.message}`, 'error');
        }
      });
      editor.querySelectorAll('[data-inspector]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.inspector;
          state.inspectorMode = mode;
          editor.querySelectorAll('[data-inspector]').forEach((b) => b.classList.toggle('active', b.dataset.inspector === mode));
          editor.querySelectorAll('[data-pane]').forEach((pane) => { pane.hidden = pane.dataset.pane !== mode; });
        });
      });
      editor.querySelector('[data-ws-save]').addEventListener('click', async () => {
        const nextKey = editor.querySelector('[data-ws-field="key"]').value.trim();
        const nextVal = wsValEl.value;
        if (!nextKey) {
          showToast('Key cannot be empty', 'error');
          return;
        }
        try {
          if (nextKey !== item.key) {
            await removeWebStorageItem(state.tab.id, state.activeTabView, item.key);
          }
          await setWebStorageItem(state.tab.id, state.activeTabView, nextKey, nextVal);
          state.expandedKey = `ws:${state.activeTabView}:${nextKey}`;
          showToast(`Saved "${nextKey}"`, 'success');
          await refreshActiveView();
        } catch (err) {
          showToast(err.message || 'Save failed', 'error');
        }
      });

      card.appendChild(editor);
    }

    card.querySelector('[data-ws-toggle]').addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      if (isExpanded) state.expandedKey = null;
      else {
        state.expandedKey = itemKey;
        state.inspectorMode = 'raw';
      }
      render();
    });
    card.querySelector('[data-ws-pin]').addEventListener('click', async (e) => {
      e.stopPropagation();
      state.pinnedKeys = await togglePinnedKey(itemKey);
      showToast(state.pinnedKeys.includes(itemKey) ? `Pinned "${item.key}"` : `Unpinned "${item.key}"`);
      render();
    });
    card.querySelector('[data-ws-copy]').addEventListener('click', (e) => {
      e.stopPropagation();
      copyText(item.value, `"${item.key}"`);
    });
    card.querySelector('[data-ws-del]').addEventListener('click', async (e) => {
      e.stopPropagation();
      await removeWebStorageItem(state.tab.id, state.activeTabView, item.key);
      if (state.expandedKey === itemKey) state.expandedKey = null;
      showToast(`Deleted "${item.key}"`);
      await refreshActiveView();
    });
    frag.appendChild(card);
  }
  listEl.appendChild(frag);
}
