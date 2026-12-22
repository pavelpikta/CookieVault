/**
 * HTML shell template for CookieVault Popup and Side Panel.
 */

import { ICONS } from './icons.js';

export function buildShell() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <header class="header">
      <div class="brand">
        <img src="../icons/icon-48.png" alt="CookieVault" class="brand-icon" />
        <div class="brand-meta">
          <div class="brand-title-row">
            <span class="brand-name">CookieVault</span>
            <span id="cookie-count" class="count-pill">0</span>
          </div>
          <span id="domain-label" class="domain-label">Loading...</span>
        </div>
      </div>
      <div class="header-actions">
        <button id="btn-density" class="icon-btn" title="Density: Comfort / Compact / Minimal / Table" aria-label="Switch density">${ICONS.density}</button>
        <button id="btn-snapshots" class="icon-btn" title="Snapshots / Profiles" aria-label="Snapshots and Profiles">${ICONS.bookmark}</button>
        <button id="btn-mask" class="icon-btn" title="Mask/reveal values" aria-label="Mask or reveal values">${ICONS.eye}</button>
        <button id="btn-theme" class="icon-btn" title="Switch theme (System / Dark / Light)" aria-label="Switch theme">${ICONS.theme}</button>
        <button id="btn-sidepanel" class="icon-btn" title="Open in Side Panel (Alt+Shift+C)" aria-label="Open in Side Panel">${ICONS.sidepanel}</button>
        <button id="btn-options" class="icon-btn" title="Options & Rules" aria-label="Options and Rules">${ICONS.settings}</button>
      </div>
    </header>

    <nav class="view-tabs" id="view-tabs" aria-label="Storage views">
      <button class="view-tab active" data-view="cookies">Cookies</button>
      <button class="view-tab" data-view="localStorage">local</button>
      <button class="view-tab" data-view="sessionStorage">session</button>
      <button class="view-tab" data-view="activity">Activity</button>
    </nav>

    <section class="controls" id="controls-bar">
      <div class="search-row">
        <div class="search-box">
          ${ICONS.search}
          <input id="search-input" class="search-input" type="search" placeholder="Search... (/)" autocomplete="off" />
          <button id="search-clear" class="search-clear" title="Clear search" hidden>&times;</button>
        </div>
        <span id="header-size-badge" class="size-badge" title="Total Cookie HTTP header size">0 B</span>
        <button id="btn-regex" class="icon-btn regex-btn" title="Toggle Regex search (.*)" aria-label="Toggle regex search">.*</button>
        <button id="btn-filters-toggle" class="icon-btn filter-toggle-btn" title="Filters, scope & sort" aria-label="Toggle filters">${ICONS.sliders}</button>
      </div>
      <div id="filters-drawer" class="filters-drawer" hidden>
        <div class="meta-bar" id="cookie-meta-bar">
          <div class="chips-row" id="filter-chips">
            <button class="chip active" data-filter="all">All</button>
            <button class="chip" data-filter="protected">Protected</button>
            <button class="chip" data-filter="session">Session</button>
            <button class="chip" data-filter="httponly">HttpOnly</button>
            <button class="chip" data-filter="secure">Secure</button>
          </div>
        </div>
        <div class="meta-bar" id="scope-sort-bar">
          <div class="scope-toggle" id="scope-toggle">
            <button type="button" class="scope-btn active" data-scope="site">This site</button>
            <button type="button" class="scope-btn" data-scope="all">All sites</button>
          </div>
          <select id="sort-select" class="sort-select" aria-label="Sort cookies">
            <option value="name">Sort: A–Z</option>
            <option value="expiry">Sort: Expiry</option>
            <option value="size">Sort: Size</option>
          </select>
        </div>
      </div>
    </section>

    <section class="quick-copy-bar" id="quick-copy-bar">
      <span class="quick-copy-label">Copy</span>
      <button id="copy-header" class="copy-pill" title="Copy as Cookie header string">Header</button>
      <button id="copy-json" class="copy-pill" title="Copy as JSON array">JSON</button>
      <button id="copy-netscape" class="copy-pill" title="Copy as Netscape cookies.txt">Netscape</button>
      <button id="copy-curl" class="copy-pill" title="Copy as cURL command">cURL</button>
    </section>

    <div id="bulk-bar" class="bulk-bar" hidden>
      <span id="bulk-count">0 selected</span>
      <div class="bulk-actions">
        <button id="bulk-copy" class="btn btn-sm">Copy</button>
        <button id="bulk-protect" class="btn btn-sm">Protect</button>
        <button id="bulk-delete" class="btn btn-sm btn-danger">Delete</button>
        <button id="bulk-clear" class="btn btn-sm">Clear</button>
      </div>
    </div>

    <div id="ws-toolbar" class="ws-toolbar" hidden>
      <span id="ws-label" class="quick-copy-label">localStorage</span>
      <div style="display:flex;gap:4px;">
        <button id="ws-export" class="btn btn-sm" title="Copy storage as JSON">Export</button>
        <button id="ws-import" class="btn btn-sm" title="Import JSON object">Import</button>
        <button id="ws-add" class="btn btn-sm btn-primary">+ Add</button>
        <button id="ws-clear" class="btn btn-sm btn-danger">Clear</button>
      </div>
    </div>

    <div id="activity-header" class="activity-header" hidden>
      <span>Recent cookie events (session)</span>
      <button id="activity-clear" class="btn btn-sm">Clear</button>
    </div>

    <main id="cookie-list" class="cookie-list" aria-live="polite"></main>

    <footer class="toolbar" id="bottom-toolbar">
      <button id="tool-add" class="tool-btn primary" title="Add new cookie">
        ${ICONS.plus}<span>Add</span>
      </button>
      <button id="tool-delete-all" class="tool-btn danger" title="Delete all non-protected cookies">
        ${ICONS.trash}<span>Delete All</span>
      </button>
      <button id="tool-block-all" class="tool-btn danger" title="Block domain and delete non-protected cookies">
        ${ICONS.ban}<span>Block All</span>
      </button>
      <button id="tool-refresh" class="tool-btn" title="Refresh">
        ${ICONS.refresh}<span>Refresh</span>
      </button>
      <button id="tool-import" class="tool-btn" title="Import cookies (JSON / Netscape / Header)">
        ${ICONS.upload}<span>Import</span>
      </button>
      <button id="tool-export" class="tool-btn" title="Export cookies">
        ${ICONS.download}<span>Export</span>
      </button>
    </footer>

    <!-- Add Cookie Modal -->
    <div id="modal-add" class="modal-backdrop" hidden>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-add-title">
        <div class="modal-header">
          <span id="modal-add-title" class="modal-title">Add Cookie</span>
          <button class="icon-btn" data-close-modal="modal-add" aria-label="Close">${ICONS.close}</button>
        </div>
        <form id="form-add-cookie">
          <div class="modal-body">
            <div class="field">
              <label class="field-label" for="add-name">Name</label>
              <input id="add-name" class="field-input" required placeholder="e.g. session_id" />
            </div>
            <div class="field">
              <label class="field-label" for="add-value">Value</label>
              <textarea id="add-value" class="field-textarea" placeholder="Cookie value"></textarea>
            </div>
            <div class="field-grid-2">
              <div class="field">
                <label class="field-label" for="add-domain">Domain</label>
                <input id="add-domain" class="field-input" required placeholder="example.com" />
              </div>
              <div class="field">
                <label class="field-label" for="add-path">Path</label>
                <input id="add-path" class="field-input" value="/" required />
              </div>
            </div>
            <div class="field">
              <div class="field-label">
                <label for="add-exp">Expiration</label>
                <div class="preset-row">
                  <button type="button" class="preset-btn" data-add-preset="3600">+1h</button>
                  <button type="button" class="preset-btn" data-add-preset="86400">+1d</button>
                  <button type="button" class="preset-btn" data-add-preset="604800">+7d</button>
                  <button type="button" class="preset-btn" data-add-preset="31536000">+1y</button>
                </div>
              </div>
              <input id="add-exp" class="field-input" type="datetime-local" />
            </div>
            <div class="field">
              <label class="field-label" for="add-samesite">SameSite</label>
              <select id="add-samesite" class="field-select">
                <option value="unspecified">Unspecified</option>
                <option value="lax">Lax</option>
                <option value="strict">Strict</option>
                <option value="no_restriction">None (requires Secure)</option>
              </select>
            </div>
            <div class="flags-row">
              <label class="checkbox-label"><input id="add-hostonly" type="checkbox" checked /> HostOnly</label>
              <label class="checkbox-label"><input id="add-session" type="checkbox" /> Session</label>
              <label class="checkbox-label"><input id="add-secure" type="checkbox" /> Secure</label>
              <label class="checkbox-label"><input id="add-httponly" type="checkbox" /> HttpOnly</label>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-close-modal="modal-add">Cancel</button>
            <button type="submit" class="btn btn-primary">Create Cookie</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Snapshots Modal -->
    <div id="modal-snapshots" class="modal-backdrop" hidden>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-snap-title">
        <div class="modal-header">
          <span id="modal-snap-title" class="modal-title">Snapshots / Profiles</span>
          <button class="icon-btn" data-close-modal="modal-snapshots" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="modal-body">
          <form id="form-save-snapshot" style="display:flex;gap:6px;">
            <input id="snap-name" class="field-input" placeholder="Profile name (e.g. admin, staging)" required />
            <button type="submit" class="btn btn-primary" style="flex-shrink:0;">Save Current</button>
          </form>
          <div id="snapshots-list" style="display:flex;flex-direction:column;gap:7px;"></div>
          <div style="border-top:1px solid var(--border-subtle);padding-top:9px;margin-top:2px;">
            <div class="field-label" style="margin-bottom:5px;">Copy current cookies to another domain</div>
            <form id="form-copy-domain" style="display:flex;gap:6px;">
              <input id="target-domain" class="field-input" placeholder="e.g. localhost or staging.site.com" required />
              <button type="submit" class="btn btn-sm btn-primary" style="flex-shrink:0;">Copy</button>
            </form>
          </div>
        </div>
      </div>
    </div>

    <!-- Import Modal -->
    <div id="modal-import" class="modal-backdrop" hidden>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-import-title">
        <div class="modal-header">
          <span id="modal-import-title" class="modal-title">Import Cookies</span>
          <button class="icon-btn" data-close-modal="modal-import" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="modal-body">
          <div class="file-row">
            <span class="field-label">Paste JSON, Netscape, or Header string</span>
            <button id="btn-import-file" type="button" class="btn btn-sm">Choose File</button>
            <input id="import-file-input" class="file-input-hidden" type="file" accept=".json,.txt,text/plain,application/json" />
          </div>
          <textarea id="import-textarea" class="field-textarea code-preview" placeholder='[{"name": "foo", "value": "bar", "domain": "example.com"}]'></textarea>
          <div id="import-status" class="import-status">Waiting for input...</div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" data-close-modal="modal-import">Cancel</button>
          <button id="btn-import-submit" type="button" class="btn btn-primary" disabled>Import Cookies</button>
        </div>
      </div>
    </div>

    <!-- Export Modal -->
    <div id="modal-export" class="modal-backdrop" hidden>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-export-title">
        <div class="modal-header">
          <span id="modal-export-title" class="modal-title">Export Cookies</span>
          <button class="icon-btn" data-close-modal="modal-export" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="modal-body">
          <div class="tabs tabs-wrap" id="export-tabs">
            <button type="button" class="tab-btn active" data-format="json">JSON</button>
            <button type="button" class="tab-btn" data-format="header">Header</button>
            <button type="button" class="tab-btn" data-format="netscape">Netscape</button>
            <button type="button" class="tab-btn" data-format="curl">cURL</button>
            <button type="button" class="tab-btn" data-format="playwright">Playwright</button>
            <button type="button" class="tab-btn" data-format="fetch">fetch()</button>
            <button type="button" class="tab-btn" data-format="python">Python</button>
            <button type="button" class="tab-btn" data-format="httpie">HTTPie</button>
          </div>
          <textarea id="export-preview" class="field-textarea code-preview" readonly></textarea>
        </div>
        <div class="modal-footer">
          <button id="btn-export-download" type="button" class="btn">Download</button>
          <button id="btn-export-copy" type="button" class="btn btn-primary">Copy</button>
        </div>
      </div>
    </div>

    <!-- Web Storage Add Modal -->
    <div id="modal-ws" class="modal-backdrop" hidden>
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <span id="modal-ws-title" class="modal-title">Add Storage Item</span>
          <button class="icon-btn" data-close-modal="modal-ws" aria-label="Close">${ICONS.close}</button>
        </div>
        <form id="form-ws-item">
          <div class="modal-body">
            <div class="field">
              <label class="field-label" for="ws-key">Key</label>
              <input id="ws-key" class="field-input" required />
            </div>
            <div class="field">
              <label class="field-label" for="ws-value">Value</label>
              <textarea id="ws-value" class="field-textarea"></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn" data-close-modal="modal-ws">Cancel</button>
            <button type="submit" class="btn btn-primary">Save</button>
          </div>
        </form>
      </div>
    </div>

    <div id="resize-handle" class="resize-handle" title="Drag to resize popup (double-click to reset)" aria-hidden="true"></div>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  `;
}
