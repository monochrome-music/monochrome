# Design

Purpose: how the UI looks and behaves. Read when: changing any user-facing UI, theme token, layout rule, or accessible component.
Last verified: 2026-12-09.

## Tokens

Core surface and interactive tokens live in [styles/tokens.css](styles/tokens.css) across twelve selectable themes (`system`, `monochrome`, `white`, `dark`, `ocean`, `purple`, `forest`, `mocha`, `machiatto`, `frappe`, `latte`, `custom`), paired with optional dynamic album-art tinting.

| Token | Monochrome Dark | White Light | Purpose |
| :--- | :--- | :--- | :--- |
| `--shell-bg` | `#050505` | `#f1f2f4` | Outer workspace frame behind top bar, rail, and stage |
| `--background` | `#111` | `#fff` | Rounded main content stage |
| `--foreground` | `#f5f5f7` | `#111114` | Primary text and headings |
| `--card` | `#181818` | `#f4f4f6` | Cards, popovers, and panels |
| `--card-foreground` | `#f5f5f7` | `#111114` | Text on card surfaces |
| `--surface-elevated` | `#202023` | `#ececef` | Elevated pills, spotlight cards, and split asides |
| `--surface-hover` | `#26262a` | `#e4e4e8` | Hover fill for interactive cards and track rows |
| `--primary` | `#1ed760` | `#1ed760` | Primary CTA fill and primary play button |
| `--primary-foreground` | `#060606` | `#060606` | Text and icons on primary CTA fill |
| `--secondary` | `#222226` | `#e8e8ec` | Secondary action and control fill |
| `--secondary-foreground` | `#e4e4e7` | `#1e1e24` | Text on secondary surfaces |
| `--muted-foreground` | `#9e9ea7` | `#52525b` | Supporting labels and hints |
| `--border` | `rgb(255 255 255 / 0.08)` | `rgb(0 0 0 / 0.09)` | Hairline separators and frame borders |
| `--accent-text` | `#1ed760` | `#117a37` | High-contrast green accent text and playing track title |
| `--ring` | `#1ed760` | `#117a37` | `:focus-visible` outline ring |
| `--text-danger` | `#f87171` | `#b91c1c` | Destructive and error messaging |

Monochrome uses `'Inter'` with Noto Sans fallbacks (plus `--font-family-ja` for Japanese locales) and a customizable `--font-size-scale` (default `100%`):

| Role | Value | Weight | Usage |
| :--- | :--- | :--- | :--- |
| Page title (`h1`) | `clamp(1.75rem, 2.5vw, 2.25rem)` | `700` | Single top-level page heading per route |
| Section title (`h2`) | `1.35rem` | `700` | Shelf headers, Library sections, detail sections |
| Card title (`h3`) | `1.35rem` - `1.75rem` hero / `0.925rem` cards | `600` - `700` | Hero card heading and media card titles |
| Body and labels | `1rem` / `0.875rem` | `400` - `500` | Tracks, descriptions, settings rows |
| Captions and badges | `0.75rem` | `500` - `600` | Explicit badge, sample rate, shelf counts |
| Spacing and shell grid | `4px` base (`--space-1` to `--space-24`) | - | `--topbar-height: 56px`, `--sidebar-width: 224px`, `--player-bar-height-desktop: 78px` |

- **Breakpoints**: Desktop (`> 1120px` full 224px rail, `769px` to `1120px` compact pills and 196px rail), Mobile and Tablet (`<= 768px` sticky top bar, off-canvas drawer sidebar, `--player-bar-height-mobile: 64px` floating mini-player above a `--mobile-nav-height: 60px` five-tab `.mobile-bottom-nav`).

## Components

All native browser popups, dropdowns, color wells, disclosures, and `title` attributes are replaced by custom accessible controls in [js/ui/components/](js/ui/components/index.ts):

- **Custom Comboboxes ([js/ui/components/custom-select.ts](js/ui/components/custom-select.ts))**: Visually hides `<select>` with `.mono-native-select-plumbing` and renders a keyboard-navigable button trigger and fixed listbox supporting Arrow keys, Home/End, Escape, type-ahead, and dynamic `MutationObserver` updates.
- **Custom Dialogs and Toasts ([js/ui/components/dialogs.ts](js/ui/components/dialogs.ts))**: Replaces `alert()`, `confirm()`, and `prompt()` with `showAlertDialog`, `showConfirmDialog`, `showPromptDialog` (focus-trapped `role="dialog"`, `aria-modal="true"`, Escape dismissal), and `#mono-toast-region` (`aria-live="polite"`).
- **Custom Color Picker ([js/ui/components/color-picker.ts](js/ui/components/color-picker.ts))**: Enhances `[type="color"]` inputs inside the Theme Store editor with swatch triggers, preset palettes, validated hex input, and live previews.
- **Custom Tooltips ([js/ui/components/tooltip.ts](js/ui/components/tooltip.ts))**: Replaces native `title` attributes with a viewport-aware `[role="tooltip"]` popover on hover (260ms delay) and `:focus-visible`.
- **Custom Disclosures ([js/ui/components/disclosure.ts](js/ui/components/disclosure.ts))**: Replaces `<details>` elements with delegated `aria-expanded` and `aria-controls` buttons toggling `[hidden]` panels.

## Patterns

- **Desktop Three-Zone Shell**: `.app-topbar` (Library brand, rail collapse toggle, Back/Forward controls, `Home`/`Discover` route pills, `<search>` form, utility links) frames the collapsible left `.sidebar` and rounded `.main-content` above a full-width three-zone `.now-playing-bar` (left transport/progress/volume, centered track metadata, right actions/fullscreen/queue).
- **Primary Pages and Detail Layouts**: `Home` combines filter chips, quick destination/recent grid, stacked playlist card decks (`.card--stacked`), and horizontal snap-scrolling `.card-shelf` rows. `Discover` pairs genre pills with a carousel spotlight and curated offline fallback. Empty `/search` shows `Browse all` tiles. `Library` adds inline list/grid and sort controls and limits sidebar shortcut highlights to the active Library tab. Album, Playlist, Mix, and Podcast routes use `.detail-split-layout` with sticky `.detail-split-aside` panels. `Artist` uses tabbed sections (`Home`, `Albums`, `Singles and EPs`, `About`, `Similar artists`).
- **Icons and Touch Targets**: Icons resolve to inline SVG sprites from `lucide-static` (`js/icons.ts`). At `<= 768px` and `@media (pointer: coarse)`, interactive controls enforce at least `44px` hit targets, and `.mobile-bottom-nav::before` renders a gradient scrim behind the floating mini-player.
- **Motion and Forms**: Global `@media (prefers-reduced-motion: reduce)` collapses transitions/animations to `0.01ms` and disables smooth scrolling. All forms (`search`, settings search, list filters, password reset, theme upload) use `novalidate` with explicit inline error containers, and UI copy avoids exclamation marks and uppercase CSS micro-labels.

## Decisions

- **Zero-framework custom controls in `js/ui/components/`**: preserves direct vanilla ESM/TypeScript DOM rendering without introducing a component framework runtime (`RESEARCH.md#client-build-testing-and-browser-primitives-2026-12-09`).
- **Separate `--highlight` and `--accent-text` tokens**: keeps `#1ed760` for dark-foreground CTA pills while giving active track titles and text links `--accent-text` (`#117a37` on light `#fff`) for 4.5:1+ contrast.
- **Route readiness flag (`dataset.routeReady`)**: synchronizes initial route rendering completion in `js/app.js` alongside `dataset.appReady` so offline/headless renders and screenshot captures wait until fallback views replace skeletons.
- **Verification**: All 36 viewport/route/theme combinations (`375px`, `768px`, `1440px` across light and dark modes for `Home`, `Discover`, `Search`, `Library`, `Settings`, and `Parties`) are captured viewport-only into [docs/screenshots](docs/screenshots) via `scripts/capture_screenshots.mjs`.
