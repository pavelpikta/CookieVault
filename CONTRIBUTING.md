# Contributing to CookieVault

Thanks for your interest in contributing!

## Local Setup

CookieVault is a zero-build Manifest V3 extension — no bundler or `npm install` is required.

1. Open `edge://extensions` (or `chrome://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the repository root folder.

## Verification

Before opening a pull request, run:

```bash
npm run check
npm test
```

## Guidelines

- Keep the extension **Manifest V3**, **zero-build**, and **100% offline** (no external network requests or tracking).
- Avoid inline scripts or inline event handlers in HTML.
- Escape all dynamic values before inserting into HTML via `escapeHtml()` from `lib/ui/dom.js`.
- Add translations to both `lib/locales/en.js` and `lib/locales/ru.js` when introducing new UI strings.
- Write concise commit messages following [Conventional Commits](https://www.conventionalcommits.org/).
