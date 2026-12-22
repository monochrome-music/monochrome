# Architecture

Purpose: how the code is organised and why. Read when: adding a module, moving code, or changing dependencies between parts.
Last verified: 2026-12-22.

## Overview

Monochrome is a client-rendered PWA built with Vite. It stores the library in IndexedDB, syncs signed-in accounts through PocketBase, and streams from catalog servers chosen at run time. Cloudflare Pages Functions in `functions/` serve link previews to crawlers and pass everyone else to the app.

```mermaid
flowchart TD
    App["js/app.js"] --> Events["js/events.js"]
    App --> Router["js/router.js"]
    App --> UI["js/ui.js"]
    App --> Player["js/player.js"]
    App -. "loaded on demand" .-> Settings["js/settings.js"]
    Events --> Parts["Feature modules: downloads, lyrics, playlists, favorites"]
    UI --> Parts
    UI --> Bridges["js/navigation.js, js/notifications.js, js/playerPresenter.js"]
    Player --> Bridges
    App --> Catalog["js/music-api.js, js/api.js, js/tracks-api.js"]
    Parts --> Data["js/storage.js, js/db.js"]
    Player --> Data
    Catalog --> Data
    Edge["functions/"] --> Shared["functions/_shared/"]
```

## Module Map

| Module or Path                                                                                                 | Responsibility                                                                                                                                             | Public API                                                                                      | May Depend On                                                  |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `js/app.js`                                                                                                    | Start-up and wiring                                                                                                                                        | Entry module                                                                                    | Everything                                                     |
| `js/events.js`, `js/events/`                                                                                   | Player controls, track selection, track actions, and the context menu                                                                                      | `initializePlayerEvents`, `initializeTrackInteractions`, `handleTrackAction`, `openContextMenu` | `js/player.js`, `js/ui.js`, feature modules, storage           |
| `js/router.js`                                                                                                 | Maps a path to a page, and unknown paths to the not-found page                                                                                             | `createRouter`, `navigate`                                                                      | `js/navigation.js`, `js/profile.js`                            |
| `js/ui.js`                                                                                                     | The `UIRenderer` class and shared page state                                                                                                               | `UIRenderer`                                                                                    | `js/ui/`, storage, bridges                                     |
| `js/ui/pages/`                                                                                                 | One module per page or page family                                                                                                                         | Method groups for `UIRenderer`                                                                  | `js/ui/trackRows.js`, feature modules                          |
| `js/ui/{trackRows,mediaCards,fullscreenPlayer,fullscreenControls}.js`                                          | Rows, cards, and the full-screen player                                                                                                                    | Method groups for `UIRenderer`                                                                  | Storage, icons                                                 |
| `js/ui/components/`                                                                                            | Accessible controls: select, dialog, tooltip, colour picker, disclosure                                                                                    | `initCustomControls`, `showAlertDialog`, `showConfirmDialog`, `showPromptDialog`                | `js/modal.js`, icons                                           |
| `js/player.js`, `js/player/`                                                                                   | Playback, with queue, recommendations, transitions, media session, sleep timer, Studio, and video parts                                                    | `Player`                                                                                        | Storage, `js/audio-context.js`, bridges                        |
| `js/audio-context.js`, `js/equalizerPresets.js`                                                                | Web Audio graph and equalizer presets                                                                                                                      | `audioContextManager`                                                                           | Storage                                                        |
| `js/studio-effects.js`, `js/studioPanel.js`                                                                    | Pitch, vocal reduction, reverb, and balance nodes, and the panel that controls them                                                                        | `StudioEffects`, `openStudioPanel`                                                              | `signalsmith-stretch`, storage                                 |
| `js/localLibrary.js`                                                                                           | Music folders on the device: scan, saved index, and file access. `MusicAPI` answers for its `local-` IDs, so album and artist pages need no second version | `localLibrary`                                                                                  | `js/db.js`, `js/taglib.ts`                                     |
| `js/soundData.js`, `js/musicalKey.js`                                                                          | Tempo and key of any song from the ReccoBeats API, by ISRC, and key names                                                                                  | `soundData`, `parseKey`                                                                         |
| `js/listSort.js`, `js/ui/listControls.js`                                                                      | What lists can be sorted and filtered by, and the button that offers it                                                                                    | `sortItems`, `filterItems`, `setupListControls`                                                 |
| `js/pageIndex.js`, `js/keyboardActions.js`, `js/commandPalette.js`                                             | Every page and tab by name, what each shortcut does, and the palette that searches both                                                                    | `getPages`, `goToPage`, `commandPalette`                                                        |
| `js/storage/themeColors.js`, `js/liquidGlass.js`                                                               | Theme shades from two colours, and the lens of the Liquid Glass bars                                                                                       | `buildCustomThemeCss`, `setLiquidGlassLenses`                                                   | None, `js/platform-detection.ts`                               |
| `js/siteMeta.js`, `js/pageMeta.js`, `vite-plugin-site-meta.js`                                                 | Titles, descriptions, features, FAQ, and structured data for the app, the build, and the crawler previews                                                  | `PAGES`, `FAQ`, `setPageMeta`                                                                   | Nothing                                                        |
| `js/music-api.js`                                                                                              | One catalog interface over all sources                                                                                                                     | `MusicAPI`                                                                                      | `js/api.js`, `js/tracks-api.js`, `js/podcasts-api.js`          |
| `js/api.js`, `js/api/`                                                                                         | Catalog client: records, search, collections, streams, and downloads of one track                                                                          | `LosslessAPI`                                                                                   | `js/source-picker.js`, `js/playback-session.js`, `js/cache.js` |
| `js/storage.js`, `js/storage/`                                                                                 | Preferences in `localStorage`, one module per area                                                                                                         | Named setting objects                                                                           | `js/content-filter.ts` only                                    |
| `js/db.js`, `js/databaseConnection.js`                                                                         | IndexedDB library, see [DATABASE.md](DATABASE.md)                                                                                                          | `db`, `adoptConnection`                                                                         | `js/accounts/syncUtils.js`                                     |
| `js/settings.js`, `js/settings/`                                                                               | Settings page, one module per area                                                                                                                         | `initializeSettings`                                                                            | Storage, audio, feature modules                                |
| `js/settings/equalizer.js`, `js/settings/equalizer/`                                                           | Precision equalizer sections around one shared state object from `context.js`                                                                              | `initializePrecisionEqualizerSettings`                                                          | Storage, `js/autoeq-engine.js`                                 |
| `js/fileDownload.ts`                                                                                           | Saves a file in the browser or through the Android bridge                                                                                                  | `triggerDownload`, `downloadTextFile`                                                           | Browser APIs only                                              |
| `js/favorites.js`, `js/collectionActions.js`, `js/playlist{Dialogs,Export,Import}.js`, `js/shortcutDialogs.js` | One user workflow each, called from every place that offers it                                                                                             | Named functions                                                                                 | `js/db.js`, bridges                                            |
| `js/{trackMetadata,trackMarkup,audioQuality,duration,text}.js`                                                 | Reads track records, words their quality and length, and turns them into escaped HTML                                                                      | Named functions                                                                                 | Storage settings only                                          |
| `js/{fileNames,fileFormats,coverImages}.js`                                                                    | Names, formats, and covers of downloaded files                                                                                                             | Named functions                                                                                 | `js/trackMetadata.js`, storage settings                        |
| `js/{menus,sharing,scheduling,errorReport,buttonLabel,repeatMode}.js`                                          | One small shared job each, named by the file                                                                                                               | Named functions                                                                                 | Nothing                                                        |
| `js/scrobblers/`, `js/multi-scrobbler.js`                                                                      | Scrobbler base classes and fan-out to every enabled service                                                                                                | `BaseScrobbler`, `AudioscrobblerClient`, `MultiScrobbler`                                       | Storage, `js/md5.js`                                           |
| `js/accounts/`                                                                                                 | Sign-in and PocketBase sync                                                                                                                                | `authManager`, `syncManager`                                                                    | `js/db.js`, `js/security.js`                                   |
| `js/security.js`, `js/mediaUpload.js`                                                                          | Sanitisers and image upload, see [SECURITY.md](SECURITY.md)                                                                                                | `sanitizeHttpUrl`, `sanitizeThemeCss`, `uploadMediaImage`                                       | Browser APIs only                                              |
| `functions/_shared/`                                                                                           | Crawler previews, catalog lookups, and time-limited requests at the edge                                                                                   | `createStaticBotHandler`, `renderBotMetaResponse`, `fetchUpstream`                              | Web Fetch API                                                  |
| `vite-plugin-security-headers.js`                                                                              | The content security policy and other headers for nginx, Cloudflare Pages, and `vite preview`, see [SECURITY.md](SECURITY.md#controls)                     | `buildContentSecurityPolicy`                                                                    | `vite-plugin-auth-gate.js`                                     |
| `.github/actions/setup/`                                                                                       | Node, Bun, and dependencies for every workflow                                                                                                             | Composite action                                                                                | `bun.lock`                                                     |
| `styles/`                                                                                                      | Ordered CSS partials imported by `styles.css`                                                                                                              | Classes and custom properties                                                                   | `styles/tokens.css` first                                      |

## Dependency Rules

`scripts/check_architecture.mjs` enforces these rules inside `npm run lint`:

- No import cycles under `js/`.
- Parts never import the module they belong to. Files in `js/ui/`, `js/player/`, `js/api/`, `js/storage/`, and `js/settings/equalizer/`, and the leaf files listed in the script, must not import `js/app.js`, `js/ui.js`, `js/player.js`, `js/events.js`, or `js/settings.js`.
- Files in `js/storage/` import nothing outside that folder except `js/content-filter.ts`. Storage is the lowest layer.
- Every relative import, static or dynamic, resolves to a file. Vite reports a wrong path in a dynamic import only when the user reaches it.
- No module has more than 1,500 lines. `js/autoeq-data.js` is exempt because it is measurement data.

`npm run lint:clones` fails when more than 0.5 percent of the lines in `js/` and `functions/` are duplicated.

Review enforces this rule:

- A module is imported either statically everywhere or dynamically everywhere. Heavy optional features (`hls.js`, `js/metadata.js`, `js/settings.js`, `js/visualizers/`) stay dynamic, so that Vite gives them their own chunk.

## Where New Code Goes

- A public page: also an entry in `PAGES` in `js/siteMeta.js`, a handler in `functions/`, and a line in `public/sitemap.xml`. A unit test compares `PAGES` with the sitemap.
- A page: a method group in `js/ui/pages/`, composed in `js/ui.js`, with its route in `js/router.js` and its markup in `index.html`.
- A workflow that several places offer: its own feature module in `js/`, so that each place calls the same function.
- A preference: the matching module in `js/storage/`.
- A settings panel: `js/settings/`, wired in `js/settings/index.js`.
- An accessible control: `js/ui/components/`, exported from its `index.ts`.
- A scrobbler: a subclass of `BaseScrobbler` or `AudioscrobblerClient`.
- A crawler preview: `functions/`, using `functions/_shared/`.
- A shared function: the module named after its job. There is no `utils.js`, so that a leaf import does not pull in unrelated code.
- A script from another host: also `scriptSources` in `vite-plugin-security-headers.js`. Never use inline event handlers, because the policy blocks them.
- A request in `functions/`: `fetchUpstream`, which has a time limit.
- A style: the matching partial in `styles/`, using tokens only. See [DESIGN.md](DESIGN.md#tokens).

## Decisions

- Large classes are split into method groups that the entry module assigns to the prototype: callers keep one `Player`, `UIRenderer`, and `LosslessAPI` object, and each part has one reason to change.
- The equalizer sections share one state object instead of a closure: the graph, bands, and profiles need the same curves, and a 3,800-line closure could not be split otherwise.
- `js/navigation.js`, `js/notifications.js`, and `js/playerPresenter.js` are bridges: lower modules can navigate, notify, and refresh the player view without importing the router, UI, or player.
- `LosslessAPI` and `MusicAPI` receive their dependencies in the constructor: tests pass fakes without changing module bindings.
- Studio stages join the audio graph only while they are in use: playback stays untouched at default values. Crossfades run outside the graph, so they wait while a stage is active.
- Speed uses `playbackRate` and pitch uses an AudioWorklet, see [RESEARCH.md](RESEARCH.md#pitch-and-speed-control-2026-12-22). The worklet is loaded from a file of this site because the content security policy in `nginx.conf` blocks blob scripts.
- `js/events.js`, `js/settings.js`, and `js/storage.js` only re-export: each folder has one public entry.

## Allowed Duplication

- `bun.lock` is the committed lockfile. npm writes its own `package-lock.json`, which stays ignored, because local set-up works with npm alone.
- Expected values in tests repeat literals from the code on purpose.

## Growth Signals

- `js/audio-context.js` or `js/app.js` reaches the 1,500-line limit. They are the two largest code modules.
- `index.html` needs the same markup in a third place. It holds every page, so that is the point to render pages from modules.
- The clone check passes 0.5 percent, or the build warns that a dynamic import will not move a module into another chunk.
