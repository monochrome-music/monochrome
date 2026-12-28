# Monochrome Music - Samsung Tizen TV test report

Date: 2026-12-22
Application: Monochrome Music 2.5.1 (`MonoMusic1.Monochrome`)
Package: `release/tizen/MonochromeMusic.wgt`
Target hardware (not tested): Samsung UA55U8500HULXL, 2026, Tizen TV

## 1. Summary

The existing Monochrome production website was built with its own Vite configuration, staged
unchanged as a Tizen TV web application, signed, installed and launched on the installed Samsung
Tizen TV 10.0 emulator. The UI, routing, search, artist/album pages, settings, player controls,
modals and playlist lifecycle were exercised. Music streaming is **BLOCKED** by Monochrome's
playback-session/Turnstile origin restriction, not by a Tizen audio defect.

| Area | Status |
| --- | --- |
| Production website build | PASSED |
| Tizen WGT staging | PASSED |
| WGT created and signed | PASSED (see package output) |
| WGT installed on TV emulator | PASSED |
| Application launched | PASSED |
| UI rendering / routing / search | PASSED |
| Remote-control navigation | PASSED (with Tizen navigation layer) |
| Settings area (all 6 tabs) | PASSED |
| Playlist create/open/delete | PASSED |
| Account UI / auth API reachability | PASSED (login itself not completed) |
| Login with an existing account | NOT TESTED - no credentials supplied |
| Session persistence across restarts | NOT TESTED - requires a logged-in session |
| Actual music streaming / playback | **BLOCKED** - external playback-session gate |
| HLS playback | NOT TESTED - depends on streaming |
| Physical Samsung TV | NOT TESTED - no TV connected |

## 2. Test environment

- Emulator VM: `t-1220-1`, platform `tv-samsung-10.0-x86_64`, HD3840 TV template.
- Tizen build reported by the emulator: `tizen_20260107.16983968`
  (`model: Emulator`, `manufacturer: Samsung`).
- Display reported by the Tizen systeminfo API: 1920x1080, 316 DPI, brightness 1.
- Network: ETHERNET (internet verified: `https://example.com` and
  `https://apiv2.monochrome.st/...` both returned HTTP 200 from inside the app).
- Resources: 1 GB RAM (`navigator.deviceMemory` = 1), 6 logical CPUs.
- Application origin: `file:///index.html` (Tizen WRT). This matters: it is not
  `https://monochrome.st`, so cookies and service-worker state are not shared with the website.
- Signing profile: `tatakai-tv` (active profile in Tizen Studio).

## 3. Build and package commands

| Command | Result |
| --- | --- |
| `bun run build:tizen` (or `npm run build:tizen`) | Runs the existing Vite build and stages `dist/tizen-wgt/` |
| `bun run package:tizen` | Signs and writes `release/tizen/MonochromeMusic.wgt` |
| `bun run install:tizen` | Installs the WGT on the connected emulator/TV |
| `bun run launch:tizen` | Launches `MonoMusic1.Monochrome` |
| `bun run test:tizen` | Installs, launches and captures runtime logs |
| `bun run build` | Original website build - still works independently |

Tizen-specific files are isolated in `tizen/`; the website source and its Vite configuration were
not changed.

### Final WGT verification

- File: `release/tizen/MonochromeMusic.wgt` - **11.61 MiB**, 159 archive entries.
- Signature entries: `author-signature.xml`, `signature1.xml` (signed Tizen package).
- Required entries present: `config.xml`, `index.html`, `icon.png`, JS/CSS bundles, fonts,
  images, PWA files.
- Release build contains no diagnostic code: `index.html` has no debug bridge, no `10.0.2.2`
  reference and no debug-client code.
- Packaged `index.html` uses `<base href="./">`; `tizen-tv-navigation.js` is included.
- The release WGT was installed on the TV emulator (`tizen install`) and launched
  (`tizen run`) successfully. The interaction suite ran against the diagnostic build, which
  contains the same website code plus the debug bridge.

## 4. Interaction test suite

Executed inside the running application on the emulator (diagnostic build).

**Result: 33 passed, 0 failed.**

Covered:

- Routes: home, library, recent, unreleased, settings, about, download, parties, podcasts,
  search (donate excluded on request, together with the sidebar footer links).
- Search: result title, track rows, Tracks/Albums/Artists tab switching, nonsense query
  (the API is fuzzy and returns results; no crash).
- Detail pages: artist page opened from an artist link, album page opened from an album card.
- Player controls: mute/restore, shuffle toggle, repeat cycle, queue panel, lyrics panel,
  play/pause with no track.
- Account dropdown, command palette, track context menu.
- Settings: every settings tab opens its content (all six tabs).
- TV navigation layer: loaded, ArrowDown moves focus, Enter activates the focused link,
  Back leaves the opened route.

### Settings area

All six visible settings tabs were opened and their content verified:

| Tab | Controls | Main headings |
| --- | --- | --- |
| Appearance | 33 | Theme, Custom Theme, Typography, Effects, Fullscreen Player, Visualizer |
| Interface | 42 | Home Page, Cards & Tracks, Now Playing, Navigation, Sidebar, Notifications |
| Audio | 132 | Playback, Volume, Spatial Audio, Equalizer, Legacy EQ, AutoEQ |
| Scrobbling | 27 | General, Sonosphere, Last.fm, Libre.fm, ListenBrainz, Maloja |
| Downloads | 20 | Quality, Bulk Downloads, File Naming, Metadata & Extras, Playlist Files |
| System | 16 | General, Data, Artists, Albums, Tracks, Debug |

A seventh settings area (`settings-tab-instances`, API Instances) exists in the DOM without its
own tab; it is reachable only through the instances UI and was not exercised.

## 5. Remote-control testing

Real remote key events were sent to the emulator and observed by the application.

- Arrow keys arrive as `ArrowDown` etc. (target `BODY` when nothing is focused).
- The BACK key arrives as `key: "XF86Back"`, `code: "Escape"`, `keyCode: 10009`.
- Focus walk observed: DOWN -> Home link, RIGHT -> sidebar toggle, DOWN -> nav back,
  DOWN -> Home tab, UP -> nav back, LEFT -> sidebar toggle.
- ENTER on a focused Library link changed the route to `/library`.
- BACK from `/library` returned to the previous route.

The website is pointer-first (many controls are `<div>`s), so a Tizen-only navigation layer
(`tizen/tv-navigation.js`) was added to the packaged build. It adds spatial navigation, Enter/Space
activation, Back handling, media keys and a focus ring without changing the layout or the website
source. Command palette and email sign-in dialog were opened with the remote path; focus stayed in
the palette input, as intended.

## 6. Playlist lifecycle

- Created a temporary playlist ("Tizen Test Playlist") through the real dialog.
- Opened it: `#page-playlist` active, title correct, 0 tracks, delete control present.
- Deleted it: the app's native `confirm()` was auto-accepted by the test harness; the playlist
  was removed from the library.
- Edit was not exercised. No user playlist existed to view otherwise.

## 7. Accounts and authentication

- Account dropdown opens ("Connect with Email").
- Email sign-in dialog opens with email, password and verification-code fields and
  Close/Forgot/Sign in/Create one/Verify/Send a new code/Back controls; it closes cleanly.
- Empty submit produced no visible validation message (minor UX observation, website behavior).
- `https://api.monochrome.st/api/auth/get-session` answered **HTTP 200** from the Tizen origin
  with body `null` (no session).
- Login was **not completed**: no Monochrome credentials were supplied, and OAuth requires a
  user to authorize an account. Session persistence and expiry therefore could not be tested.
- No passwords, private secrets or session tokens were packaged in the WGT.

## 8. Playback chain and the external blocker

Verified request/error chain (track IDs truncated, no tokens present):

1. User plays a track -> `https://apiv2.monochrome.st/listen/<track>?q=lossless`.
2. Response: **HTTP 401**, `access-control-allow-origin: *`, `content-type: application/json`
   (no playback session).
3. The app requests a playback session from `https://apiv2.monochrome.st/session`, which needs a
   Cloudflare Turnstile token.
4. Because the app runs from `file://`, `playback-session.js` uses the framed challenge
   `https://monochrome.st/challenge`.
5. The challenge page's own source only posts its result to Tauri parent origins:
   `tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost`.
   A `file://` Tizen parent cannot receive it, so the challenge times out.
6. Media element: `PIPELINE_ERROR_NETWORK`; `NotSupportedError` code 4.
7. Retries: 6 stream requests total over ~82 s (initial, two renewals, then `n=1`, `n=2`, `n=3`),
   then the app stopped. This is bounded, not an endless loop.
8. User-visible message: `"One More Time" isn't available from any source right now.`

This is an external integration blocker: it requires a Tizen-supported authentication/playback
session flow from the Monochrome backend owner. It was not bypassed, mocked, or worked around.

## 9. Web platform compatibility (Tizen TV 10.0 emulator)

| Feature | Result |
| --- | --- |
| Tizen Web API | Available |
| fetch / HTTPS | Working |
| localStorage | Working |
| IndexedDB | Working (`MonochromeDB`, `monochrome-cache`) |
| Cache API | Available |
| Service Worker API | Present, but registration fails on `file://` (PWA unavailable in a WGT) |
| AudioContext | Available; initializes to `running` (44100 Hz) |
| HTMLAudioElement | Available; MP3/AAC/FLAC/Opus report "probably" |
| MediaSource / HLS.js | MediaSource available; HLS.js bundled (`hls` chunk); actual HLS not tested |
| Media Session | Available |
| WebGL / WebGL2 | Available |
| Tauri native audio | Not active (runtime absent, code falls back to the web path) |
| Capacitor | Web platform only; no native runtime required |
| Client-side routing | Working (history/pushState) |

## 10. Performance

Measurements from the emulator (debug build, same web code as release apart from diagnostics):

- Startup (warm): first paint ~490-566 ms, FCP ~632-805 ms, DOMContentLoaded ~944-987 ms.
- Startup (cold): first paint ~850 ms, FCP ~1453 ms, DOMContentLoaded ~2133 ms.
- Startup long tasks: many 50-600 ms tasks; the largest 2-4 s tasks occurred during search
  recommendation prefetch (dozens of `catalog/search/tracks?...` requests taking 1.4-4.7 s each).
- Steady state: 60 FPS on home, during scrolling, and in the fullscreen player after settling.
  A transient ~25 FPS state was observed in the fullscreen player but could not be reproduced
  after the app settled; toggling blur, animations, CD ring, cover and visualizer showed no
  consistent difference, so no optimization was kept for it.
- DOM growth: stable at ~10.7k nodes across repeated navigation - no leak observed.
- JS heap: `performance.memory` reports capped/quantized values on this engine, so heap growth
  could not be measured reliably.

### Optimization kept: remote-input latency

The navigation layer originally rebuilt its focusable-element list synchronously inside the key
handler. Measured first-key latency after a page change: **227-411 ms**. The scan now runs as a
debounced background task; the key path only filters and selects. Measured after the change:
**6.5-9 ms** on settled pages (77 ms on the first cold page). This is the only performance change
kept, because it is the only one with a reproducible before/after improvement.

## 11. Known issues and limitations

- Streaming/playback is blocked by the playback-session origin restriction (section 8).
- Login/session persistence could not be tested without an account.
- The app's global shortcut handler throws `TypeError: e.target.matches is not a function` when a
  key event is dispatched on a non-Element target (`document`). Real remote events target
  `BODY`/elements, so this was only observed with synthetic test events; the Tizen navigation
  layer now dispatches on Elements.
- Service worker/PWA installation is unavailable on `file://`.
- The `instances` settings area has no visible tab.
- Physical TV behavior, distributor-certificate/DUID requirements for retail TV installation,
  HLS playback and long playback sessions remain unverified.

## 12. Next steps outside this packaging task

1. Backend owner provides an official Tizen playback-session flow (registered Tizen client,
   supported Turnstile mechanism, session issued and validated server-side).
2. A test Monochrome account is supplied to verify login, logout, persistence and expiry.
3. Install the WGT on the physical Samsung UA55U8500HULXL with a distributor certificate that
   includes its DUID, then repeat the interaction suite and playback tests.
