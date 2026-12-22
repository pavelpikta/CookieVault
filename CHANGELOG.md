# Changelog

All notable changes to **CookieVault** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-22

### Added
- Manifest V3 popup, resizable **Side Panel**, and **Options & Rules** console.
- Full cookie CRUD with plain & Regex (`.*`) search, attribute filters, scope toggle (`This site` / `All sites`), sorting (`A–Z`, `Expiry`, `Size`), pinned favorites, bulk selection actions, and **Undo** toast.
- Protect/Lock cookies (skipped by *Delete All* and auto-restored on removal/mutation) and Block rules (`exact`, `contains`, `wildcard`).
- Value inspector with **JWT** decoding (`Header`, `Payload`, `iat`/`exp`), **URL** & **JSON** decoding, inline **Format / Minify**, expiry badges, security hints (`No HttpOnly` / `Insecure`), and value masking.
- **Snapshots / Profiles** with one-click restore, **Diff** view, and **Copy to Domain**.
- 8 export formats (`JSON`, `Header`, `Netscape`, `cURL`, `Playwright`, `fetch()`, `Python requests`, `HTTPie`), auto-detecting importer, and live `Cookie:` header byte-size indicator.
- `localStorage` and `sessionStorage` manager with Raw/Decoded editor, JSON Format/Minify, pin, export, and import.
- Real-time **Activity Watcher** feed (`SET`, `UPDATE`, `REMOVE`, `BLOCKED`, `RESTORED`).
- 4 density modes (`Comfort`, `Compact`, `Minimal`, `Table`), drag-to-resize popup (`360–800 × 420–600 px`), visual size presets with exact `W×H` inputs, `Dark` / `Light` / `System` themes, and **EN / RU** localization (`lib/locales/`).
- Keyboard shortcuts (`/` search, `Esc` close, `Alt+Shift+C` Side Panel, `Alt+Shift+H` copy header) and page context menu actions.
- Offline backup & restore for rules, snapshots, and preferences (`schemaVersion: 2`) with key/ID sanitization.
- Zero-dependency `node:test` unit test suite (18 tests) and GitHub Actions CI + ZIP packaging workflow.
