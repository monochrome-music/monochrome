# Architecture

Purpose: how the codebase is organised and why. Read when: adding a module, moving code, or changing dependencies between parts.
Last verified: 2026-12-09.

## Overview

Monochrome runs as a client-rendered PWA built with Vite, backed by IndexedDB locally, PocketBase for optional account sync, and Cloudflare Pages Functions (`functions/`) for crawler OpenGraph previews and SPA fallbacks.

```mermaid
flowchart LR
    Entry["js/app.js"] --> Router["js/router.js & js/events.js"]
    Router --> UI["js/ui.js"]
    Router --> Player["js/player.js"]
    Router --> Settings["js/settings/"]
    UI --> Presenter["js/playerPresenter.js"]
    Player --> Presenter
    UI --> API["js/music-api.js & js/api.js"]
    Player --> API
    API --> Storage["js/storage.js & js/db.js"]
    Storage --> Sync["js/accounts/syncUtils.js"]
    Edge["functions/**/*.js"] --> SharedEdge["functions/_shared/"]
```

## Module Map

| Module or Path | Responsibility | Public API | May Depend On |
| --- | --- | --- | --- |
| `js/app.js` | Application bootstrap and event wiring | Entry module | All app modules |
| `js/router.js`, `js/navigation.js` | Client-side routing and navigation bridge | `createRouter`, `navigate`, `updateTabTitle` | `js/profile.js`, `js/tracker.js`, `js/utils.js` |
| `js/player.js`, `js/playerPresenter.js` | Audio/video playback queue and UI bridge | `Player`, `registerPlayerPresenter`, `getPlayerPresenter` | `js/playback-session.js`, `js/notifications.js`, `js/storage.js` |
| `js/ui.js`, `js/ui/components/` | Page rendering and custom accessible controls | `UIRenderer`, `initCustomControls`, `showToast` | `js/navigation.js`, `js/notifications.js`, `js/storage.js` |
| `js/settings/` | Tabbed settings handlers behind `js/settings.js` | `initializeSettings` | `js/storage.js`, `js/audio-context.js`, `js/autoeq-engine.js` |
| `js/music-api.js`, `js/api.js`, `js/tracks-api.js` | Catalogue search and stream resolution | `MusicAPI`, `LosslessAPI` | `js/source-picker.js`, `js/playback-session.js`, `js/utils.js` |
| `js/downloads.js`, `js/notifications.js` | Track/bulk downloads and notification toasts | `downloadTrackWithMetadata`, `showNotification` | `js/playlist-generator.js`, `js/bulk-download-writer.ts`, `js/db.js` |
| `js/scrobblers/scrobblerBase.js` | Shared scrobbler timers and signing | `BaseScrobbler`, `AudioscrobblerClient` | `js/storage.js`, `js/md5.js` |
| `js/accounts/`, `js/db.js` | Auth, IndexedDB storage, PocketBase sync | `MusicDatabase`, `syncManager`, `authManager`, `minifyLibraryItem` | `js/accounts/syncUtils.js`, `js/accounts/config.js`, `js/security.js` |
| `js/security.js`, `js/mediaUpload.js` | Input/CSS/URL sanitisation, literal parser, image upload | `sanitizeHttpUrl`, `sanitizeThemeCss`, `parseRelaxedContainerLiteral`, `uploadMediaImage` | Browser Web APIs (`URL`, `fetch`) |
| `functions/_shared/` | Crawler HTML meta tags, Tidal/CSV helpers | `createStaticBotHandler`, `renderBotMetaResponse`, `fetchWithTidalFallback` | Runtime Web Fetch API |
| `styles/` | Ordered CSS partials imported by `styles.css` | CSS cascade variables and component classes | `styles/tokens.css` first |

## Dependency Rules

- Leaf UI components (`js/ui/components/*`, `js/notifications.js`, `js/navigation.js`, `js/playerPresenter.js`, `js/accounts/syncUtils.js`, `js/security.js`, `js/mediaUpload.js`) must not import `js/app.js`, `js/ui.js`, `js/player.js`, `js/events.js`, or `js/settings.js`: enforced by `node scripts/check_architecture.mjs` inside `npm run lint`.
- No circular ES module imports are permitted anywhere under `js/`: enforced by DFS cycle detection in `scripts/check_architecture.mjs`.
- Modules loaded synchronously on boot (such as `js/downloads.js`, `js/storage.js`, and `js/podcasts-api.js`) must be imported statically everywhere, while heavy optional features (`hls.js`, `metadata.js`, `settings.js`, `butterchurn.js`, `smart-recommendations.js`) remain purely dynamic so Vite splits chunks without duplicate warnings.

## Where New Code Goes

- Add new accessible UI controls under `js/ui/components/` and export them through `js/ui/components/index.ts`.
- Add new scrobbler integrations by extending `BaseScrobbler` or `AudioscrobblerClient` in `js/scrobblers/scrobblerBase.js`.
- Add new settings panels under `js/settings/` and wire them in `js/settings/index.js`.
- Add new crawler metadata routes under `functions/` by importing helpers from `functions/_shared/botMeta.js` and `functions/_shared/tidalMetaApi.js`.
- Add new styles to the matching partial under `styles/` in base-before-modifier selector order.

## Decisions

- **Presenter and navigation indirection (`playerPresenter.js`, `navigation.js`, `notifications.js`)**: broke the `ui.js <-> listening-party.js <-> player.js` and `router.js <-> profile.js` cycles without changing caller ergonomics.
- **Constructor dependency injection on `LosslessAPI` and `MusicAPI`**: keeps test doubles deterministic under Vitest Browser Mode on Windows without mutating module bindings.
- **Split CSS and settings into ordered domain partials**: eliminated the 14,188-line `styles.css` and 7,489-line `js/settings.js` monoliths while keeping global cascade and lazy settings loading intact.

## Allowed Duplication

- `js/playlist-generator.js` and `js/playlist-importer.js` contain isolated parser and emitter branches for playlist formats with different field schemas.
- `functions/podcasts/[id].js` keeps its SHA-1 request signing inline rather than bundling external crypto utilities into Cloudflare Pages edge handlers.

## Growth Signals

- Any module exceeding 1,500 lines without a clean internal submodule boundary (`js/settings/equalizer.js` and `js/ui.js` are current watch candidates).
- `jscpd` duplicated-line ratio rising above 5 percent across `js/` and `functions/`.
- Any Vite `dynamic import will not move module into another chunk` warning in `npm run build`.
