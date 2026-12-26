# Development

Purpose: how to run, configure, test, and deploy Monochrome. Read when: setting up the project or changing its code.
Last verified: 2026-12-22.

- [Quick Start](#quick-start)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Structure](#structure)
- [Environment Variables](#environment-variables)
- [API](#api)
- [Scripts](#scripts)
- [Testing](#testing)
- [Build and Deployment](#build-and-deployment)
- [Troubleshooting](#troubleshooting)
- [Known Limitations](#known-limitations)

## Quick Start

Prerequisites: [Node.js](https://nodejs.org/) 22+ (or [Bun](https://bun.sh/)), and [Git](https://git-scm.com/).

Run all commands from the repository root:

```bash
npm run dev
```

- `npm run dev` installs dependencies on the first run and after they change, then serves the app on `http://127.0.0.1:5173/` and opens it in the browser. The first run takes a few minutes, later runs a few seconds. If port 5173 is busy, the next free port is used and printed.
- If the first run is interrupted, run the command again to resume.
- Configuration is optional. To change it, copy `.env.example` to `.env` (see [Environment Variables](#environment-variables)).
- Catalog pages work locally, but upstream streams do not, because their session check rejects `127.0.0.1`. Local files play.
- Docker quick start: see [DOCKER.md](../DOCKER.md) for container profiles (`monochrome`, `pocketbase`, `dev`).

## Features

- **Lossless and Local Audio**: lossless/Hi-Res stream resolution with API instance failover, offline IndexedDB library cache, ReplayGain normalisation, parametric AutoEQ, stereo width/HRTF processing.
- **Local Library**: music folders from the device appear as albums, artists, and songs with their tags and covers, and in search. Files are never uploaded, but lyrics, tempo, and key of a local song are looked up online by title, artist, or ISRC. Chromium browsers remember folders. Firefox and Safari ask again after a reload.
- **Tempo and Key**: streamed and local songs show their tempo and key, which come from the tags or the free [ReccoBeats](https://reccobeats.com) database.
- **Sorting and Filtering**: one button per list opens a panel with a text filter, an order that is remembered, and filters for key, tempo, genre, length, year, and quality where the songs have them.
- **Studio**: pitch by up to 12 semitones with fine tuning, speed from 0.25x to 4x, natural or shifted voice, vocal reduction, reverb, balance, section loops, presets, and settings remembered per track. Podcasts keep their own speed.
- **Interface and Visuals**: a black and white identity, one-click looks with the colours of seven other music apps, more colour themes, a custom theme from two colours, switches for rounded corners, colour artwork, and Liquid Glass, a Community Theme Store (`js/themeStore.js`), animated HLS album art, synced word/karaoke lyrics (`am-lyrics`), Butterchurn/spectrum visualisers, keyboard shortcuts for every main action (`?` lists them), and a Command Palette (Jump To, `Ctrl+K`) that opens any page or tab.
- **Downloads and Metadata**: single and bulk ZIP/folder downloads (`client-zip`, `@ffmpeg/ffmpeg`, `@dantheman827/taglib-ts`) embedding ID3/FLAC/MP4 cover art and lyrics.
- **Listening Stats**: play counts, listening time, and top artists and songs, kept in the browser. Links can carry a start time (`/track/<id>?t=83`).
- **Sync and Social**: optional cross-device sync via PocketBase (`database/pb_schema.json`), public user profiles, real-time listening parties, and scrobbling to Last.fm, Libre.fm, ListenBrainz, Maloja, and Sonosphere.

## Tech Stack

| Tool / Library              | Version                          | Purpose                                                   | Where Used                                                                |
| --------------------------- | -------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------- |
| Vite                        | `^7.3.8`                         | Dev server, bundler, middleware plugins                   | `vite.config.ts`, `vite-plugin-*.js`                                      |
| TypeScript / ES Modules     | `^5.9.3`                         | Browser UI modules and custom accessible components       | `js/`, `js/ui/components/`                                                |
| Signalsmith Stretch         | `^1.3.2`                         | Pitch and formant shifting in an AudioWorklet             | `js/studio-effects.js`                                                    |
| PocketBase SDK              | `^0.26.8`                        | Account data, profiles, playlists, community themes       | `js/accounts/pocketbase.js`                                               |
| Better Auth                 | `^1.6.26`                        | OAuth and email session client                            | `js/accounts/`                                                            |
| FFmpeg.wasm & TagLib.wasm   | `^0.12.15` / `^0.1.5`            | In-browser audio transcoding and metadata tagging         | `js/downloads.js`, `js/metadata.js`, `js/taglib.ts`                       |
| hls.js & Butterchurn        | `^1.6.15` / `^2.6.7`             | Video, animated covers, and the MilkDrop WebGL visualiser | `js/player/`, `js/visualizers/`                                           |
| Vitest & Playwright         | `^4.1.2` / `^1.58.2`             | Headless Chromium integration suite and screenshots       | `js/tests/`, `scripts/`                                                   |
| ESLint, Stylelint, HTMLHint | `^9.39.3` / `^17.6.0` / `^1.9.2` | Code, CSS cascade, HTML, and boundary linting             | `eslint.config.js`, `.stylelintrc.json`, `scripts/check_architecture.mjs` |

## Structure

```text
.
|-- assets/               Static icon assets for packaging and Capacitor
|-- database/             PocketBase JSON schema definition
|-- docker/               Dockerfile, dev Dockerfile, and Compose stack
|-- docs/                 Development guide, README pictures, and screenshots
|-- functions/            Cloudflare Pages Functions for crawler pages and link previews
|-- images/               Inline SVG icons compiled by vite-plugin-svg-use.ts
|-- js/                   Client modules, UI primitives, settings panels, tests
|-- public/               Static web manifest, service worker helpers, datasets
|-- scripts/              Cross-platform dev, test, lint, security, screenshot scripts
|-- styles/               Ordered CSS partials imported by styles.css
|-- tests/                Node tests: server security, keyboard use, and end to end
`-- workers/              Cloudflare Worker for trending / Explore KV caching
```

See [ARCHITECTURE.md](../ARCHITECTURE.md) for module responsibilities and dependency rules.

## Environment Variables

Copy `.env.example` to `.env` for local overrides or configure secrets inside Cloudflare Pages / Docker environment settings. Never commit `.env` or real secrets.

| Variable                                                                     | Requirement    | Purpose                                                    | Format                   | Safe Example                       | Default                                     | Security Notes                                                              |
| ---------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------- | ------------------------ | ---------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------- |
| `HOST`, `PORT`                                                               | Optional       | Local Vite dev bind address and port                       | IP string, port integer  | `127.0.0.1`, `5173`                | `127.0.0.1`, `5173`                         | Bind `127.0.0.1` for local dev                                              |
| `AUTH_ENABLED`                                                               | Optional       | Enable signed preview session gate                         | Boolean string           | `false`                            | `false`                                     | Requires `AUTH_SECRET` when `true`                                          |
| `AUTH_SECRET`                                                                | Conditional    | Cookie session HMAC signing key                            | Random hex/base64 string | `<32-char-secret>`                 | None                                        | Required at runtime when `AUTH_ENABLED=true`, never bake into Docker layers |
| `AUTH_GATE_TOKEN`                                                            | Optional       | Static shared verification token for preview gate          | Random opaque string     | `<token>`                          | None                                        | Compared via SHA-256 constant-time equality when upstream verifier is unset |
| `COOKIE_SECURE`                                                              | Optional       | Set `Secure` attribute on `mono_session` cookie            | Boolean string           | `true`                             | `false`                                     | Set `true` behind TLS                                                       |
| `POCKETBASE_URL`, `AUTH_URL`, `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`     | Optional       | Backend identity & sync endpoints                          | HTTPS URL / project ID   | `https://api.example.com`          | Unset                                       | Injected into runtime config without secrets                                |
| `TIDAL_CLIENT_ID`, `TIDAL_CLIENT_SECRET`                                     | Edge optional  | Tidal OAuth credentials for Pages bot previews             | Client ID and secret     | `<client-id>`                      | Unset                                       | Configure only in `.dev.vars` / Cloudflare dashboard                        |
| `TIDAL_API_BASE_URL`                                                         | Edge optional  | Proxy for Tidal requests of the Pages bot previews         | HTTPS URL                | `https://tidal-proxy.example.com`  | `https://api.tidal.com`                     | Receives the Tidal access token, so use only a proxy you run                |
| `NGINX_HEADERS_FILE`                                                         | Build optional | File that receives the security headers for nginx          | File path                | `/app/security-headers.conf`       | Unset                                       | Set by `docker/Dockerfile`                                                  |
| `PODCASTINDEX_API_KEY`, `PODCASTINDEX_API_SECRET`                            | Edge optional  | PodcastIndex SHA-1 auth for bot previews                   | API key and secret       | `<api-key>`                        | Unset                                       | Configure only in Cloudflare bindings                                       |
| `MONOCHROME_API_INSTANCES`                                                   | Edge optional  | Comma-separated upstream HiFi instance URLs                | Comma-separated URLs     | `https://eu-central.monochrome.tf` | Built-in list                               | Public upstream base URLs only                                              |
| `AUTH_SERVER_URL`                                                            | Edge optional  | Data API base URL for profile and shared playlist previews | HTTPS URL                | `https://api.example.com`          | Unset (those previews fall back to the app) | Public base URL only                                                        |
| `BETTER_AUTH_URL`                                                            | Optional       | Used when `AUTH_URL` is unset                              | HTTPS URL                | `https://api.example.com`          | Unset                                       | Public base URL only                                                        |
| `SESSION_MAX_AGE`                                                            | Optional       | Lifetime of the session cookie                             | Milliseconds             | `604800000`                        | 7 days                                      | Shorter is safer on shared devices                                          |
| `VITE_EXPLORE_WORKER`, `VITE_DEEZER_PROXY`                                   | Build optional | Sources for new and trending music                         | HTTPS URL                | `https://explore.example.com`      | Built-in worker, none                       | Compiled into the client, so never secret                                   |
| `MEDIA_UPLOAD_API_KEY`, `VITE_MEDIA_UPLOAD_URL`, `VITE_MEDIA_UPLOAD_API_KEY` | Optional       | Optional upload endpoint override and shared key           | HTTPS URL, API key       | `/upload`                          | `/upload`                                   | Avoid shipping privileged static `VITE_*` keys to public browsers           |
| `PB_ADMIN_EMAIL`, `PB_ADMIN_PASSWORD`                                        | Docker profile | Initial PocketBase admin bootstrap in Compose              | Email, password          | `admin@example.com`                | Unset (required if PocketBase runs)         | Compose fails if omitted                                                    |

## API

When preview auth gating or local upload plugins run in `vite.config.ts` (`configurePreviewServer` / `configureServer`):

| Method | Route              | Purpose                                                                   | Auth                                         | Request Body / Params                            | Responses                                                                    |
| ------ | ------------------ | ------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `GET`  | `/health`          | Container and server health check                                         | None                                         | None                                             | `200 OK` (`text/plain`: `OK`)                                                |
| `POST` | `/api/auth/login`  | Verify user token with configured provider and mint `mono_session` cookie | Same-origin + valid token                    | JSON `{"userId":"u1","token":"..."}` (max 64 KB) | `200 {"ok":true}`, `400`/`401`, `403`, `413`                                 |
| `POST` | `/api/auth/logout` | Clear session cookie and send `Clear-Site-Data`                           | Same-origin                                  | Empty                                            | `200 {"ok":true}`, `403`                                                     |
| `POST` | `/upload`          | Upload cover or avatar raster image (max 10 MB)                           | Same-origin, API key or session when enabled | `multipart/form-data` field `file`               | `200 {"success":true,"url":"..."}`, `400`, `401`, `403`, `413`, `415`, `500` |

Example login request and response:

```bash
curl -X POST http://127.0.0.1:4173/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"userId":"user123","token":"<verified-token>"}'
```

```json
{
    "ok": true
}
```

Cloudflare Pages Functions under `functions/` intercept crawler `User-Agent` headers to return escaped HTML with a title, description, structured data, and readable text for the public pages, tracks, albums, artists, playlists, podcasts, user profiles, and unreleased projects, while passing regular browsers to the SPA `dist/` bundle.

## Scripts

| Command                                            | Action                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                      | Installs dependencies when needed and starts the dev server (`scripts/dev.mjs`)                                |
| `npm run build`                                    | Builds the production bundle into `dist/`                                                                      |
| `npm run preview`                                  | Serves production `dist/` build with optional auth gate and `/health`                                          |
| `npm run lint`                                     | Runs `eslint`, `stylelint`, `htmlhint`, and `scripts/check_architecture.mjs`                                   |
| `npm run lint:clones`                              | Fails when more than 0.5 percent of `js/` and `functions/` is duplicated                                       |
| `npm run format`                                   | Formats source files with Prettier                                                                             |
| `npm run install:playwright`                       | Downloads the Chromium build that the tests and captures use                                                   |
| `npm run test:headless`                            | Runs Playwright-backed Vitest suites under `js/` headlessly                                                    |
| `npm run test:security`                            | Runs Node middleware security regression tests (`tests/security-server.test.mjs`)                              |
| `npm run test:e2e`                                 | Runs the server and interface end-to-end tests in Chromium                                                     |
| `npm run test:build`                               | Opens the build in `dist/` under its security headers. Run `npm run build` first                               |
| `npm audit --omit=dev --audit-level=high`          | Verifies zero high/critical production runtime dependency advisories                                           |
| `node scripts/capture_screenshots.mjs --url <url>` | Saves screenshots of a running app. `--gallery docs/screenshots/themes` saves the theme pictures of the README |
| `node scripts/capture_readme_art.mjs`              | Plays generated demo songs in the app and saves the README pictures in `docs/brand`                            |
| `node scripts/audit_copy_case.mjs`                 | Lists text that may not be in Title Case. Most hits are log text                                               |
| `node scripts/check_secrets.mjs`                   | Scans staged files for credentials. The pre-commit hook runs it. CI adds `--all` to scan every tracked file    |

## Testing

- **Browser suite (`npm run test:headless`)**: runs every `js/**/*.test.{js,ts}` file in headless Chromium: storage, the library database, catalog requests and failover, lyrics, equalizer imports, Studio, themes, the local library, page metadata, and sanitisers.
- **Keyboard navigation suite (`node --test tests/frontend-interactions.test.mjs`)** runs the app in Chromium with a disposable library and controlled upstream responses.
- **End-to-end suite (`npm run test:e2e`)**: runs the server routes and the main interface flows. Stop other development servers first, because a second one can cause page-load timeouts.
- **Server security suite (`npm run test:security`)**: tests the sign-in gate, the upload route, and the content security policy.
- **Production build suite (`npm run test:build`)**: opens the finished build in Chromium and fails when its content security policy blocks a script, style, or font that the app needs.

## Build and Deployment

- **Cloudflare Pages**: deploys static assets from `dist/` paired with edge routes in `functions/` (`npx wrangler pages dev dist` for local preview).
- **Docker**: builds `dist/` with Bun and serves it from unprivileged Nginx (`USER nginx` on port `4173`) with `/health` probes and the headers that `vite-plugin-security-headers.js` generates. See [DOCKER.md](../DOCKER.md).

## Troubleshooting

| Problem                                      | Likely Cause                                                  | Diagnostic Command                       | Resolution                                                               |
| -------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------ |
| Chromium browser binary missing during tests | Playwright browsers not yet downloaded inside `.cache/`       | `npm run install:playwright`             | Re-run Playwright install then `npm run test:headless`                   |
| Port `5173` already in use on `npm run dev`  | Previous dev server or conflicting service holding port       | Read the port that `npm run dev` prints  | Use the printed address, stop the other process, or set `PORT` in `.env` |
| A feature works in development only          | The content security policy blocks a host                     | Browser console, or `npm run test:build` | Add the host in `vite-plugin-security-headers.js`                        |
| Self-hosted streaming returns API error      | Public HiFi instances restrict unofficial third-party origins | Check Settings > Servers                 | Set your own endpoint under Settings > Servers > Dev Mode                |
| Pre-commit hook blocks commit                | Staged diff matches a forbidden key/token pattern             | `node scripts/check_secrets.mjs`         | Unstage and remove secret material before committing                     |

## Known Limitations

- Pitch processing delays audio by about 0.12 seconds, so lyrics and video run slightly ahead.
- Crossfade pauses while a Studio effect or a loop is active.
- The lens effect of Liquid Glass needs a Chromium browser. Others show the blur only.
- Official Appwrite authentication and hosted streaming endpoints reject unverified third-party domains on public deployments (`INSTANCES.md`).
- Community YouTube links embedded in listening party chat render inside third-party YouTube iframes and follow YouTube embed privacy policies.
