# Security Policy

## Privacy & Local-Only Model

CookieVault operates **100% offline** inside your browser:
- All cookies, rules, snapshots, and preferences are stored locally via `chrome.storage.local` and `chrome.storage.session`.
- The extension makes **no external network requests** and contains **no telemetry or analytics**.

## Reporting a Vulnerability

If you discover a security issue (such as XSS, improper permission usage, or backup import handling):

1. Do **not** open a public issue with exploit details.
2. Report it privately via [GitHub Security Advisories](https://github.com/pavelpikta/CookieVault/security/advisories/new) or contact the repository owner directly.

Please include steps to reproduce and the affected file(s) so the issue can be verified and patched quickly.
