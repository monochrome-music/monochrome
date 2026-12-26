# Research

Purpose: dated evidence behind technology and design decisions. Read when: choosing or revisiting a library, service, model, dataset, or approach.
Last verified: 2026-12-22.

## Online Tempo and Key (2026-12-22)

**Brief:** Get the tempo and key of any song online, so streamed songs have them too and the device does less work.
**Scope:** direct requests to each service, the ReccoBeats documentation and terms, and the running app with streamed pages and 90 local songs.
**Findings:**

- ReccoBeats returns tempo, key, and mode for up to 40 ISRCs per request, needs no account, and allows requests from browsers. Its terms allow free personal and commercial use, and say that the analysis is its own. It has no uptime promise, limits traffic with status 429, and asks clients to cache.
- It knew 35 of 40 songs on a worldwide chart, and 41 of 42 on three streamed pages. All 90 local songs were found: 44 by the ISRC in their tags, 46 by an ISRC from the catalog.
- Deezer returns the tempo only, for one song per request, and does not allow direct requests from browsers. GetSongBPM needs an API key. AcousticBrainz answers by MusicBrainz ID, not by ISRC.
- On-device estimates were built first and removed. They took about two seconds per song, read fast songs at half speed, and gave different keys for 5 of 22 songs that came in several versions. No small package for key detection was found, and `essentia.js` 0.1.3 is AGPL-3.0 and about 10 MB.
- No service was found that offers waveforms by ISRC, so lists do not show them.
  **Decision:** Adopt ReccoBeats, and save its answers. Tags win. Songs that it does not know show no tempo or key.
  **Sources:** [ReccoBeats introduction](https://reccobeats.com/docs/documentation/introduction), [ReccoBeats terms](https://reccobeats.com/docs/documentation/terms-of-service), [ReccoBeats rate limits](https://reccobeats.com/docs/documentation/rate-limiting), [essentia.js](https://www.npmjs.com/package/essentia.js).

## Pitch and Speed Control (2026-12-22)

**Brief:** Change pitch without changing speed on a live media element, and let a voice sound lower or keep its character.
**Scope:** Read the README, manifest, and source of the npm package below, and search summaries for the alternatives and for features that comparable players offer.
**Findings:**

- `signalsmith-stretch` 1.3.2 is MIT licensed, has no dependencies, runs in an AudioWorklet, accepts live input, and controls formants separately from pitch. It ignores its own rate setting for live input.
- `@soundtouchjs/audio-worklet` 2.1.1 is MPL-2.0 and has no formant control.
- Measured in Chromium: a 1,000 Hz tone moved to 500 Hz at -12 semitones, with a processing delay of 0.12 seconds. A tone shared by both channels fell by about 60 dB with full vocal reduction. Lyrics and video are not shifted to match the delay.
- Practice and slow-down players commonly offer tempo, pitch, A-B loops, vocal reduction, balance, and settings per track.
  **Decision:** Adopt `signalsmith-stretch` for pitch and keep `playbackRate` for speed. Build vocal reduction, reverb, and balance from native Web Audio nodes.
  **Sources:** [signalsmith-stretch](https://www.npmjs.com/package/signalsmith-stretch), [SoundTouchJS worklet](https://www.npmjs.com/package/@soundtouchjs/audio-worklet), [Poweramp practice features](https://forum.powerampapp.com/topic/1412-musicians-practice-features/), [MolaPlayer](https://apps.apple.com/ca/app/molaplayer/id524906469).

## Liquid Glass and Theme Colours (2026-12-22)

**Brief:** Offer a Liquid Glass material and familiar colour schemes without a heavy dependency.
**Scope:** Search summaries of the pages below, and rendering checks in Chromium on Windows.
**Findings:**

- `backdrop-filter` accepts an SVG filter, which can bend the background, only in Chromium. WebKit and Firefox have open requests for it.
- Blurring before the displacement keeps text behind a bar unreadable. The other order left it sharp along the edges.
- Brand colours were confirmed for Spotify, Deezer, and Tidal. The colours for Apple Music, YouTube Music, Amazon Music, and SoundCloud are close matches from general knowledge.
- No reliable measurement of the performance cost was found, so the filter is limited to bars, panels, and overlays.
  **Decision:** Build. A CSS blur is the base, and a small displacement map per bar adds the lens in Chromium.
  **Sources:** [Liquid Glass in CSS and SVG](https://medium.com/ekino-france/liquid-glass-in-css-and-svg-839985fcb88d), [WebKit bug 245510](https://bugs.webkit.org/show_bug.cgi?id=245510), [Mozilla idea](https://connect.mozilla.org/t5/ideas/support-svg-filters-in-backdrop-filter-for-advanced-glass/idc-p/98505), [LogRocket](https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/), [Spotify](https://mobbin.com/colors/brand/spotify), [Deezer](https://mobbin.com/colors/brand/deezer-sa), [Tidal](https://mobbin.com/colors/brand/tidal-music).

## Search and AI Discovery (2026-12-22)

**Brief:** Make public pages readable for search engines, answer engines, and AI assistants.
**Scope:** Search summaries of Google's guidance, reviewed on 2026-12-22.
**Findings:**

- Google states that its AI features need no special files or schema: crawlable pages with clear text and ordinary SEO are what count.
- Crawlers that do not run JavaScript see only what the server sends, so the pages in `functions/` carry headings, text, links, and JSON-LD.
  **Decision:** Keep one source of page text in `js/siteMeta.js`. `public/llms.txt` stays as a small aid for other assistants, without an expected effect on Google.
  **Sources:** [Google AI optimisation guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [Search Engine Land summary](https://searchengineland.com/google-publishes-guide-on-optimizing-for-generative-ai-features-477671).

## Interface References (2026-12-13)

**Brief:** Replace a frontend that mixed several visual languages with one flat, solid system, and remove duplicate routes to the same action.
**Scope:** Opened the public web versions of five products at 1440px in dark mode on 2026-12-13, signed out. TIDAL and YouTube Music did not render usable pages in an automated browser, so nothing was taken from them.
**Findings:**

- Apple Music: one sidebar for all places, one solid shell colour, hairline separators, and a large page title that matches the active sidebar item. Its floating player covers content, which was not taken.
- Spotify: one solid pill per group for the main action, and search as the centre of the top bar. It frames every region as its own rounded panel, which was the pattern that made this app look crowded, and it was not taken.
- Linear: neutral surfaces with one accent, quiet metadata, and rows whose actions sit in one menu. Its low-contrast secondary text was not taken.
- All three use sentence case in body text. The product owner asked for Title Case, so the references were not followed here.
  **Decision:** Borrow these patterns and build on the existing zero-framework components. A component library would add a second visual language and a runtime.
  **Sources:** [Apple Music](https://music.apple.com/us/new), [Spotify](https://open.spotify.com/), [Linear](https://linear.app/).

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

## Content Security Policy (2026-12-22)

- **Brief**: the policy must stop injected scripts without breaking the static build, which has inline scripts and is served by nginx, Cloudflare Pages, and `vite preview`.
- **Scope**: the production build in Chromium with the old and the new policy, and nginx 1.28.3 on Windows.
- **Findings**: the old policy blocked both inline scripts, the late stylesheets, the Deezer charts, and visitor counts. Reading the code showed the same for the playback check and FFmpeg. Butterchurn builds its presets with `new Function`.
- **Decision**: Build. Hashes are computed from the finished pages, because a nonce needs a server that rewrites each response. `unsafe-eval` is allowed for the visualizer. Without it the policy would be stricter, but a visible feature would stop working.
- **Not checked**: Firefox, Safari, and a live Cloudflare Pages deployment.
