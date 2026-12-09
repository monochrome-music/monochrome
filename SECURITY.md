# Security

Purpose: how this project is protected and what risk remains. Read when: touching authentication, input handling, secrets, dependencies, CI, or infrastructure.
Last verified: 2026-12-09.

## Reporting

Report suspected vulnerabilities privately to the repository maintainers through GitHub Security Advisories (`Security > Advisories > Report a vulnerability`) rather than public issues. Include reproduction steps, affected files or endpoints, and potential impact.

## Threat Model

- **Assets**: user OAuth/PocketBase session cookies (`mono_session`), IndexedDB library data (`MonochromeDB`), Cloudflare Pages upstream API credentials (`TIDAL_CLIENT_ID`, `TIDAL_CLIENT_SECRET`, `PODCASTINDEX_API_KEY`, `PODCASTINDEX_API_SECRET`), third-party scrobbler session keys, and GitHub Actions deployment secrets (`GITHUB_TOKEN`, `DEPLOY_HOOK_URL`).
- **Trust boundaries**: unauthenticated browser clients, community themes and profile fields stored in PocketBase, real-time listening party chat messages, local Vite dev/preview middleware (`vite-plugin-auth-gate.js`, `vite-plugin-upload.js`), Cloudflare Pages Functions (`functions/`), and Cloudflare Worker (`workers/hot-new-worker.js`).
- **Entry points**: community theme CSS/fonts, URL query/hash routes, chat messages, scrobbler metadata, `/api/auth/login` and `/api/auth/logout`, `POST /upload`, and bot-crawler preview routes under `functions/`.
- **Primary threats**: stored XSS via unescaped metadata or community themes, arbitrary code evaluation via fallback JSON/Python parsers, unauthenticated session minting on the preview auth gate, untrusted SVG/script uploads, secret leakage in source and Git history, and CI pull-request privilege escalation.

## Controls

- **Client sanitisation (`js/security.js`, `js/utils.js`)**: `parseRelaxedContainerLiteral` replaces `new Function` evaluation and blocks `__proto__`/`constructor`/`prototype` keys. `sanitizeHttpUrl`, `sanitizeThemeCss`, `sanitizeCssDeclarationValue`, `sanitizeFontFamily`, and `sanitizeFontStylesheetUrl` constrain URLs, community theme styles, and external fonts. `escapeHtml` and `DOMParser`-based `decodeHtml` guard HTML templates across profiles, search, listening parties, downloads, equaliser profiles, and bot previews (`functions/_shared/botMeta.js`).
- **Server auth & uploads (`vite-plugin-auth-gate.js`, `vite-plugin-upload.js`, `js/mediaUpload.js`)**: `POST /api/auth/login` enforces same-origin checks, a 64 KB JSON cap (`413`), and upstream/token verification before creating `mono_session` (`httpOnly`, `sameSite: 'lax'`, optional `secure: true` via `COOKIE_SECURE=true`). `POST /upload` enforces same-origin checks, auth/API-key verification, a 10 MB limit, and a raster image MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`), omitting raw internal error messages.
- **Containers & edge headers (`docker/Dockerfile`, `docker/docker-compose.yml`, `nginx.conf`, `workers/hot-new-worker.js`)**: Nginx runs unprivileged (`USER nginx`) with `server_tokens off`, security response headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`), and `/health`. Docker images exclude `AUTH_SECRET` from build arguments, PocketBase Compose requires explicit `PB_ADMIN_EMAIL` and `PB_ADMIN_PASSWORD`, and `workers/hot-new-worker.js` returns generic 500 JSON without stack traces.
- **CI, audit & commit guardrails (`.github/workflows/lint.yml`, `.github/workflows/tests.yml`, `.github/dependabot.yml`, `.githooks/pre-commit`, `scripts/check_secrets.mjs`)**: Lint workflow runs read-only (`permissions: contents: read`) without PR fork code auto-commits, executes `npm run test:security` and `npm audit --omit=dev --audit-level=high`, and Dependabot tracks `npm`, `github-actions`, and `devcontainers`. Install hooks locally with `git config core.hooksPath .githooks`.

## Findings

| ID | Severity | CWE | Status | Location | Fix |
| --- | --- | --- | --- | --- | --- |
| SEC-01 | Critical | CWE-94 | Fixed | `js/accounts/pocketbase.js` | Replaced `new Function` Python-repr fallback with `parseRelaxedContainerLiteral` in `js/security.js` |
| SEC-02 | Critical | CWE-287 | Fixed | `vite-plugin-auth-gate.js` | Enforced token verification against PocketBase/Appwrite/BetterAuth/`AUTH_GATE_TOKEN`, CSRF origin check, and 64 KB body limit |
| SEC-03 | High | CWE-798 | Fixed | `functions/track/[id].js`, `functions/album/[id].js`, `functions/podcasts/[id].js`, `js/app.js`, `js/profile.js` | Removed hardcoded Tidal, PodcastIndex, and media upload keys in favour of env vars and `js/mediaUpload.js` |
| SEC-04 | High | CWE-79 | Fixed | `js/listening-party.js`, `js/themeStore.js`, `js/utils.js`, `js/profile.js`, `js/ui.js`, `js/downloads.js`, `js/settings/` | Switched chat rendering to DOM nodes, escaped templates, removed inline handlers/Tenor `<script>`, and sanitised CSS/font injection |
| SEC-05 | High | CWE-434 | Fixed | `vite-plugin-upload.js` | Added origin check, API-key/session gating, 10 MB cap, and raster-only MIME validation (`415` otherwise) |
| SEC-06 | High | CWE-94 | Fixed | `.github/workflows/lint.yml` | Removed `contents: write`, PR head repo checkout, `continue-on-error`, and auto-commit pushes |
| SEC-07 | Medium | CWE-209 | Fixed | `workers/hot-new-worker.js`, `js/lastfm.js` | Removed stack trace responses and `API_SECRET` console logging |
| SEC-08 | Medium | CWE-250 | Fixed | `docker/Dockerfile`, `docker/docker-compose.yml`, `nginx.conf` | Removed build `ARG AUTH_SECRET`, dropped default `changeme` password, switched Nginx to `USER nginx`, added security headers |
| SEC-09 | Low | CWE-1395 | Open (dev only) | `package.json` (`devDependencies`) | `npm audit --omit=dev` passes with 0 vulnerabilities. 25 dev-only advisories remain in `@lhci/cli`, `htmlhint`, and `vite-plugin-pwa` |

## Residual Risks and Required Actions

- **Rotate exposed historical secrets**: commits `c573ff1f` and `e3a70869` (Tidal OAuth client credentials), `d13f664d` (PodcastIndex API key/secret), and `6c9ff0d8` (media upload worker API key) remain in Git history. Rotate all three credential sets upstream and update `.dev.vars` / Cloudflare Pages environment bindings (`VITE_MEDIA_UPLOAD_API_KEY`, `MEDIA_UPLOAD_API_KEY`, `TIDAL_CLIENT_ID`, `TIDAL_CLIENT_SECRET`, `PODCASTINDEX_API_KEY`, `PODCASTINDEX_API_SECRET`).
- **Client `VITE_MEDIA_UPLOAD_API_KEY` visibility**: any `VITE_*` variable compiled into client bundles is visible to browser callers. Terminate uploads through a server-authenticated route (`POST /upload` with session cookie or Cloudflare Worker session verification) instead of static client headers in public production deployments.
- **Third-party community embeds**: YouTube video embeds inside listening party chat load `https://www.youtube.com/embed/<id>` inside an `iframe` and are subject to Google embed cookies when played.
