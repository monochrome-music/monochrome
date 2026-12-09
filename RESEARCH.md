# Research

Purpose: dated evidence behind technology and design decisions. Read when: choosing or revisiting a library, service, model, dataset, or approach.
Last verified: 2026-12-09.

## Client Build, Testing, and Browser Primitives (2026-12-09)

**Brief:** Standardise the frontend build, real-browser test runner, and accessible UI controls while eliminating dependency bloat and cycle warnings.
**Scope:** Inspected `package.json`, `vite.config.ts`, `js/ui/components/`, `styles/`, and `scripts/`.
**Findings:**
- The codebase already pairs `vite` `^7.3.1` with `vitest` `^4.1.2` and `@vitest/browser-playwright` `^4.1.2`, allowing DOM, IndexedDB, and Web Audio integration tests to execute against real Chromium engines without JSDOM polyfill drift.
- Native HTML `<select>`, `<details>`, `window.alert`/`confirm`/`prompt`, and `[title]` attributes rendered inconsistently across themes and lacked keyboard contrast guarantees, whereas custom components in `js/ui/components/` (`custom-select.ts`, `dialogs.ts`, `color-picker.ts`, `tooltip.ts`, `disclosure.ts`) add full ARIA state and focus management with zero external UI framework overhead.
- Splitting monolith stylesheets and settings logic into domain partials (`styles/*.css` imported in cascade order by `styles.css`, `js/settings/*.js` behind `js/settings.js`) preserved zero-config Vite asset bundling while allowing Stylelint (`stylelint-config-standard` `^39.0.1`) and ESLint (`eslint` `^9.39.3`) to run with 0 errors.
**Decision:** Retain Vite 7 + Playwright-backed Vitest + zero-framework custom TypeScript UI primitives (`Adopt` existing stack). Add a standalone `node:test` script (`npm run test:security`) for Node HTTP middleware (`vite-plugin-auth-gate.js`, `vite-plugin-upload.js`) excluded from Vitest browser discovery so both client and server security boundaries stay tested cleanly.
**Sources:** Repository files `package.json`, `vite.config.ts`, `js/ui/components/`, `DESIGN.md`, and `ARCHITECTURE.md`.

## Security Hardening and Client Sanitisers (2026-12-09)

**Brief:** Eliminate dynamic code evaluation (`new Function`), unverified session minting, stored CSS/DOM XSS, and hardcoded secrets across client and edge runtime code.
**Scope:** Audited all JS, Cloudflare Pages Functions (`functions/`), Vite plugins, Workers, Docker configs, and GitHub Actions workflows.
**Findings:**
- Historical PocketBase migration recovery in `js/accounts/pocketbase.js` used `new Function('return ' + ...)` to read Python-style `'...'` / `True` / `False` / `None` strings, exposing stored execution vectors despite regex pre-filtering. Writing a zero-eval recursive-descent parser (`parseRelaxedContainerLiteral` in `js/security.js`) with key filtering (`__proto__`, `constructor`, `prototype`) handles those legacy payloads deterministically.
- `DOMParser().parseFromString(..., 'text/html')` decodes entities safely in an inert document without firing inline event attributes such as `onerror` (unlike mounting untrusted HTML via `element.innerHTML`).
- Community themes (`js/themeStore.js`) previously inserted unescaped CSS/font URLs into `<style>` and `<link>` elements. Constraining custom fonts to explicit character sets (`SAFE_FONT_FAMILY_RE`) and HTTPS Google Fonts / explicit font extensions plus stripping `@import`, `@charset`, `</style`, `expression()`, and arbitrary external `url()` blocks prevents CSS data exfiltration.
- Hardcoded upload and catalog keys in client and edge code remain recoverable in Git history even after removal, requiring runtime environment bindings plus upstream key rotation (`SECURITY.md`).
**Decision:** Implement lightweight zero-dependency validation in `js/security.js`, replace hardcoded keys with environment variables (`functions/`, `js/mediaUpload.js`), and enforce verification/CSRF/MIME gates in `vite-plugin-auth-gate.js` and `vite-plugin-upload.js`. Heavy DOM sanitisation libraries (such as DOMPurify) were not added because escaping plain text and constructing DOM nodes with `textContent` avoids parsing arbitrary untrusted rich HTML altogether.
**Sources:** Repository files `js/security.js`, `js/mediaUpload.js`, `vite-plugin-auth-gate.js`, `vite-plugin-upload.js`, `functions/_shared/botMeta.js`, and `SECURITY.md`.
