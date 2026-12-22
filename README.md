<div align="center">
  <img src="icons/icon-128.png" width="84" height="84" alt="CookieVault logo" />
  <h1>CookieVault</h1>
  <p><strong>A modern, zero-build Manifest V3 cookie & web storage manager for Microsoft Edge and Google Chrome.</strong></p>
  <p>Inspect, edit, decode, protect, block, snapshot, and export cookies and web storage — 100% offline with zero dependencies.</p>
</div>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/popup-dark.png" width="320" alt="CookieVault Popup — Dark Mode" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/options-dark.png" width="520" alt="CookieVault Options — Density & Size Pickers" />
</p>

## Why CookieVault?

CookieVault replaces the typical stack of multiple cookie extensions (full editor + lightweight list + developer extractor) with a single fast, cohesive DevTool designed around clean neutral surfaces and Cloudflare Kumo UI–inspired tokens.

## Features

| Area | Capabilities |
|---|---|
| **Cookies** | Full CRUD, plain & Regex (`.*`) search, filters (`All`, `Protected`, `Session`, `HttpOnly`, `Secure`), scope (`This site` / `All sites`), sorting (`A–Z`, `Expiry`, `Size`), pinned favorites, bulk select actions, **Undo** toast |
| **Protect & Block** | Lock cookies to skip *Delete All* and auto-restore on external changes/removal; block rules by domain/name/path (`exact`, `contains`, `wildcard`) |
| **Inspector** | Auto-detect **JWT** (Header, Payload, `iat`/`exp` countdown), **URL-decoded**, and **JSON** values; inline **Format / Minify**; expiry badges; `No HttpOnly` / `Insecure` security hints; value masking (eye toggle) |
| **Profiles & Transfer** | **Snapshots** with one-click restore & **Diff** (`+ added`, `~ changed`, `- removed`); **Copy to Domain** (e.g. `localhost:3000`, `staging.example.com`) |
| **Export & Import** | 8 export formats: `JSON`, `Header`, `Netscape`, `cURL`, `Playwright`, `fetch()`, `Python requests`, `HTTPie`; auto-detecting importer; live `Cookie:` header byte-size warning (`> 4 KB` / `> 8 KB`) |
| **Web Storage** | Inspect, edit, decode, format JSON, pin, export, and import `localStorage` and `sessionStorage` |
| **Activity Watcher** | Real-time `SET` / `UPDATE` / `REMOVE` / `BLOCKED` / `RESTORED` log in session storage with one-click **Block** |
| **Surfaces & Customization** | Popup + resizable **Side Panel** + **Options** console; 4 density modes (`Comfort`, `Compact`, `Minimal`, `Table`); drag-to-resize popup (`360–800 × 420–600 px`) + size presets & `W×H` inputs; `Dark` / `Light` / `System` themes; **EN / RU** localization |

## Keyboard Shortcuts & Context Menu

| Shortcut | Action |
|---|---|
| `/` | Focus search input |
| `Esc` | Close active modal or collapse expanded row |
| `Alt+Shift+C` | Open CookieVault Side Panel |
| `Alt+Shift+H` | Copy active tab cookies as `Cookie:` header |

Right-click any page → **CookieVault** to copy cookies as **Header** / **JSON** or open the **Side Panel**.

## Installation (Unpacked)

1. Clone or download this repository.
2. Open `edge://extensions` (or `chrome://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the project root directory.

## Project Structure

```text
CookieVault/
├── manifest.json                 # Manifest V3 configuration
├── background/
│   └── service-worker.js         # Protect/block rules, activity log, badge, menus, commands
├── lib/
│   ├── cookies.js                # chrome.cookies CRUD & URL helpers
│   ├── decode.js                 # JWT, URL & JSON decoders, expiry formatting
│   ├── formats.js                # 8 serializers & auto-detecting parser
│   ├── i18n.js                   # Locale loader & sensitive-cookie detector
│   ├── locales/                  # Per-language dictionaries (en.js, ru.js)
│   ├── storage.js                # Local/session storage, snapshots, diff, backup hardening
│   ├── web-storage.js            # localStorage / sessionStorage scripting bridge
│   ├── ui-app.js                 # Main popup & side panel controller
│   └── ui/                       # Icons, DOM helpers, shell template & view renderers
├── popup/popup.html              # Toolbar popup shell
├── sidepanel/sidepanel.html      # Side panel shell
├── options/                      # Rules, density/size pickers, preferences & backup console
├── styles/                       # Design tokens, app & options stylesheets
├── icons/                        # 16×16, 48×48, 128×128 PNG icons
└── tests/                        # Built-in node:test unit suite
```

## Privacy

- **100% local & offline.** All cookies, rules, snapshots, and preferences stay strictly in your browser (`chrome.storage.local` / `chrome.storage.session`).
- Zero telemetry, zero analytics, zero external network requests.

## Development & Testing

No build step or `node_modules` required. Run checks and unit tests with Node.js:

```bash
npm test
npm run check
```

## License

MIT
