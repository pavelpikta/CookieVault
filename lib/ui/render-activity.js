/**
 * Live Activity Watcher view renderer.
 */

import { addBlockedRule, normalizeDomain } from '../storage.js';
import { escapeHtml } from './dom.js';

export function renderActivity(listEl, { state, showToast }) {
  const q = state.searchQuery.trim().toLowerCase();
  const entries = state.activityLog.filter(
    (e) => !q || (e.name || '').toLowerCase().includes(q) || (e.domain || '').toLowerCase().includes(q)
  );
  if (entries.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-title">No activity yet</div><div class="empty-desc">Navigate or interact with websites to watch cookie events in real time.</div></div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const e of entries) {
    const row = document.createElement('div');
    row.className = 'activity-item';
    const time = new Date(e.timestamp).toLocaleTimeString();
    row.innerHTML = `
      <div class="activity-main">
        <div class="activity-top">
          <span class="badge act-${escapeHtml(e.action)}">${escapeHtml(e.action)}</span>
          <span class="activity-name" title="${escapeHtml(e.name)}">${escapeHtml(e.name)}</span>
        </div>
        <div class="activity-meta">${escapeHtml(e.domain || '')} • ${time}</div>
      </div>
      ${e.action !== 'BLOCKED' && e.action !== 'REMOVE' ? `<button class="btn btn-sm btn-danger" data-act-block title="Block this cookie">Block</button>` : ''}
    `;
    const blockBtn = row.querySelector('[data-act-block]');
    if (blockBtn) {
      blockBtn.addEventListener('click', async () => {
        await addBlockedRule({
          domain: normalizeDomain(e.domain),
          name: e.name,
          matchMode: 'exact',
          enabled: true,
        });
        showToast(`Blocked "${e.name}"`, 'success');
      });
    }
    frag.appendChild(row);
  }
  listEl.appendChild(frag);
}
