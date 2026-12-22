/**
 * Shared DOM escaping, theming, toast, decoding & formatting helpers for CookieVault UI modules.
 */

import { decodeJwt, isJwt, trySmartDecode } from '../decode.js';

export const textEncoder = new TextEncoder();

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBytes(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

export function toDatetimeLocalValue(unixSeconds) {
  if (!Number.isFinite(unixSeconds)) return '';
  const d = new Date(unixSeconds * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocalValue(val) {
  if (!val) return undefined;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : undefined;
}

const SAME_SITE_LABELS = { no_restriction: 'None', lax: 'Lax', strict: 'Strict' };
export function sameSiteLabel(value) {
  return SAME_SITE_LABELS[value] || null;
}

export function clampPopupSize(width, height) {
  return {
    width: Math.min(800, Math.max(360, Math.round(Number(width) || 430))),
    height: Math.min(600, Math.max(420, Math.round(Number(height) || 590))),
  };
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme || 'system';
}

let toastTimer = null;

export function showToast(message, type = 'default', action = null) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = '';
  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;
  el.appendChild(msgSpan);

  if (action && typeof action.onClick === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label || 'Undo';
    btn.addEventListener('click', async () => {
      if (toastTimer) clearTimeout(toastTimer);
      el.className = 'toast';
      await action.onClick();
    });
    el.appendChild(btn);
  }

  el.className = 'toast show' + (type !== 'default' ? ` ${type}` : '');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = 'toast';
  }, action ? 5000 : 2200);
}

/**
 * Shared JWT / URL / JSON decoded pane builder for Cookie and Web Storage editors.
 */
export function buildDecodedPane(value, activeTab = 'raw', { showJwtMeta = true } = {}) {
  const jwtDecoded = isJwt(value) ? decodeJwt(value) : null;
  const smartDecoded = !jwtDecoded ? trySmartDecode(value) : null;
  if (!jwtDecoded && !smartDecoded) {
    return { canDecode: false, decodedLabel: '', html: '' };
  }

  const decodedLabel = jwtDecoded ? 'JWT' : smartDecoded.kind;
  const hiddenAttr = activeTab === 'decoded' ? '' : 'hidden';

  if (jwtDecoded) {
    const expBadge = jwtDecoded.expInfo
      ? `<span class="badge ${jwtDecoded.expInfo.state === 'expired' ? 'badge-expired' : jwtDecoded.expInfo.state === 'expiring' ? 'badge-exp-soon' : 'badge-secure'}">${escapeHtml(jwtDecoded.expInfo.relative)}</span>`
      : '';
    const meta = showJwtMeta && (jwtDecoded.expInfo || jwtDecoded.iatStr)
      ? `<div class="jwt-meta">
           ${jwtDecoded.iatStr ? `<span><b>iat:</b> ${escapeHtml(jwtDecoded.iatStr)}</span>` : ''}
           ${jwtDecoded.expInfo ? `<span><b>exp:</b> ${escapeHtml(jwtDecoded.expInfo.dateStr)}</span>` : ''}
         </div>`
      : '';
    return {
      canDecode: true,
      decodedLabel,
      html: `
        <div class="decoded-box" data-pane="decoded" ${hiddenAttr}>
          <div class="decoded-section-label"><span>Header</span></div>
          <pre class="decoded-pre">${escapeHtml(JSON.stringify(jwtDecoded.header, null, 2))}</pre>
          <div class="decoded-section-label"><span>Payload</span>${expBadge}</div>
          <pre class="decoded-pre">${escapeHtml(JSON.stringify(jwtDecoded.payload, null, 2))}</pre>
          ${meta}
        </div>
      `,
    };
  }

  return {
    canDecode: true,
    decodedLabel,
    html: `
      <div class="decoded-box" data-pane="decoded" ${hiddenAttr}>
        <div class="decoded-section-label"><span>${escapeHtml(smartDecoded.kind)}</span></div>
        <pre class="decoded-pre">${escapeHtml(smartDecoded.text)}</pre>
      </div>
    `,
  };
}
