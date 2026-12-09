# Monochrome Design System

Purpose: how the user interface looks, scales, and behaves. Read when: changing any user-facing screen, token, or UI primitive.
Last verified: 2026-12-09.

## Design Direction and Brand Personality

Monochrome is an album-art-first lossless music streaming client shaped around calm, tactile hardware restraint rather than promotional feeds. The layout draws on four shipping references (Linear, Spotify Web, Apple Music Web, and Bandcamp): a persistent left navigation rail anchored by a single clear vertical indicator pill, a single-column content stage led by one focal element per screen, and a floating glassmorphic now-playing dock that clears scrolled content safely on every viewport. Each screen gives the eye a clear three-level focal hierarchy: Level 1 for the active page title and single primary action, Level 2 for tab bars, welcome actions, and settings controls, and Level 3 for secondary metadata and transport icons.

## Design Tokens

Core surface and interactive tokens live in [styles.css](styles.css) across twelve selectable themes (`system`, `monochrome`, `white`, `dark`, `ocean`, `purple`, `forest`, `mocha`, `machiatto`, `frappe`, `latte`, `custom`), paired with dynamic album-art tinting when enabled.

| Token | Monochrome Dark | White Light | Purpose |
| :--- | :--- | :--- | :--- |
| `--background` | `#0a0a0a` | `#f5f5f5` | App canvas background |
| `--foreground` | `#f5f5f5` | `#1a1a1a` | Primary text and headings |
| `--card` | `#141414` | `#e8e8e8` | Cards, popovers, panels |
| `--card-foreground` | `#f5f5f5` | `#1a1a1a` | Text on card surfaces |
| `--primary` | `#f5f5f5` | `#1a1a1a` | Primary CTA fill |
| `--primary-foreground` | `#0a0a0a` | `#f5f5f5` | Text on primary CTA fill |
| `--secondary` | `#1f1f1f` | `#ddd` | Secondary action and surface fill |
| `--secondary-foreground` | `#e0e0e0` | `#2a2a2a` | Text on secondary surfaces |
| `--muted-foreground` | `#a0a0a0` | `#555` | Supporting labels and hints |
| `--border` | `#2a2a2a` | `#ccc` | Hairline separators and borders |
| `--ring` | `#f5f5f5` | `#1a1a1a` | `:focus-visible` outline ring |
| `--text-danger` | `#f87171` | `#b91c1c` | Destructive and error messaging |

Catppuccin `latte` and `machiatto` token pairs were corrected to meet WCAG AA 4.5:1 text contrast on cards and secondary controls, and `color-scheme` is explicitly declared across `:root` and all light/dark theme selectors so browser scrollbars and system UI match the active theme.

## Typography and Spacing Scale

Monochrome uses `'Inter'` paired with the Noto Sans family fallback stack (plus `--font-family-ja` for Japanese locales) and a customizable base `--font-size-scale` (default `100%`).

| Role | Token / Value | Weight | Usage |
| :--- | :--- | :--- | :--- |
| Page Title (`h1`) | `clamp(1.75rem, 2.5vw, 2.25rem)` | `700` | Single top-level page heading per route |
| Section Title (`h2`) | `1.75rem` desktop, `1.5rem` mobile | `700` | Home carousels, Library sections, detail sections |
| Card Title (`h3`) | `1.35rem` - `1.75rem` welcome / `0.95rem` cards | `600` - `700` | Hero card heading and media card titles |
| Body & UI Labels | `--text-base` (`1rem`) / `--text-sm` (`0.875rem`) | `400` - `500` | Tracks, descriptions, settings rows |
| Captions & Badges | `--text-xs` (`0.75rem`) | `500` - `600` | Explicit badge, sample rate, group subtitles |
| Spacing Scale | `--space-1` (`0.25rem`) to `--space-24` (`6rem`) | - | 4px grid mapped to `--spacing-xs` through `--spacing-3xl` |

Bottom clearance on `.main-content` is `calc(var(--player-bar-height-desktop) + 3.5rem)` on desktop and `calc(var(--player-bar-height-mobile) + 4rem)` to `4.5rem` on mobile so lists and forms always scroll above the floating `.now-playing-bar`.

## Components and Custom Controls

All browser-native popups, native dropdowns, native color wells, native disclosures, and native `title` tooltips have been replaced with custom accessible primitives under `js/ui/components/`:

- **Custom Comboboxes ([js/ui/components/custom-select.ts](js/ui/components/custom-select.ts))**: Visually hides each `<select>` with `.mono-native-select-plumbing` and renders a keyboard-navigable button trigger + fixed listbox supporting Arrow keys, Home/End, Escape, type-ahead, and dynamic `<option>` MutationObserver sync.
- **Custom Dialogs and Toasts ([js/ui/components/dialogs.ts](js/ui/components/dialogs.ts))**: Replaces `alert()`, `confirm()`, and `prompt()` with `showAlertDialog`, `showConfirmDialog`, `showPromptDialog` (focus-trapped `role="dialog"` with `aria-modal="true"` and Escape dismissal), plus non-blocking `showToast` notifications in `#mono-toast-region` (`aria-live="polite"`).
- **Custom Color Picker ([js/ui/components/color-picker.ts](js/ui/components/color-picker.ts))**: Enhances `[type="color"]` inputs in the Theme Store editor with a swatch button, curated preset grid, validated hex input, and live color preview popover.
- **Custom Tooltips ([js/ui/components/tooltip.ts](js/ui/components/tooltip.ts))**: Converts native `title` attributes into a viewport-aware `[role="tooltip"]` overlay triggered on hover (260ms delay) and keyboard `:focus-visible`, guarding capture listeners with `event.target instanceof Element`.
- **Custom Disclosures ([js/ui/components/disclosure.ts](js/ui/components/disclosure.ts))**: Replaces `<details>` elements in the playlist importer and artist social menus with delegated `aria-expanded` + `aria-controls` buttons toggling `[hidden]` panels.

## Navigation and Form Architecture

- Skip link `.skip-link` jumps straight to `<main id="main-content" tabindex="-1">` when tabbed from load.
- Sidebar links toggle both `.active` and `aria-current="page"` synchronously on initial load in [js/app.js](js/app.js) and on SPA route transitions in [js/ui.js](js/ui.js).
- Header search is enclosed in a `<search>` landmark with `novalidate` on its form, while the detached `/` shortcut pill was removed to keep header density clean.
- Empty-state onboarding on Home presents four wired actions: `#welcome-explore-btn`, `#welcome-picks-btn`, `#welcome-search-btn`, and `#welcome-local-btn`.
- Every form (`search`, settings search, library track filter, playlist track filter, password reset, theme upload) uses `novalidate` with explicit error feedback containers.

## Responsive, Touch, and Motion Strategy

- **Breakpoints**: Desktop (> `1024px` two-column grid), Tablet (`<= 1024px` 160px rail), Mobile (`<= 768px` drawer sidebar + bottom two-row dock, `<= 480px` compact spacing).
- **Touch Targets**: On `@media (max-width: 768px)` and `@media (pointer: coarse)`, all interactive buttons, selects, nav links, color swatches, header account button, and player transport controls enforce at least `44px` target sizing with comfortable tap clearance.
- **Motion**: Global `@media (prefers-reduced-motion: reduce)` reduces animation/transition durations to `0.01ms` and disables smooth scrolling.
- **Verification**: All 42 audited viewport/route/theme combinations (`375px`, `768px`, `1440px` across light and dark modes) pass with zero horizontal overflow, zero console/page errors, zero unenhanced `<select>`/`<details>`/`[title]` leaks, and verified `44px+` mobile tap targets. Official screenshots live in [docs/screenshots](docs/screenshots).
