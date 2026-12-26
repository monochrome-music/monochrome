# Design

Purpose: how the UI looks and behaves. Read when: changing any user-facing UI, text, theme token, layout rule, or accessible control.
Last verified: 2026-12-22.

The name is the default design: black, white, and square, like the pixels in the logo. The listener can change the colours, corners, artwork, and material, and every screen has to work in each combination. By default there is no accent hue. Whatever is active inverts, so the current page, tab, and track, and the play button, are solid blocks of the text colour. Artwork is printed in black and white, and colour returns when it is hovered, focused, or playing.

## Tokens

[styles/tokens.css](styles/tokens.css) holds the scales, [styles/themes.css](styles/themes.css) the colours, and [styles/looks.css](styles/looks.css) the corners and the glass. Components use tokens and no raw values.

| Token                | Black Theme               | White Theme         | Role                                                       |
| :------------------- | :------------------------ | :------------------ | :--------------------------------------------------------- |
| `--background`       | `#000`                    | `#fff`              | Whole shell: page, sidebar, top bar, and mobile navigation |
| `--card`             | `#0f0f0f`                 | `#f5f5f5`           | Panels, dialogs, menus, notices, and the player bar        |
| `--foreground`       | `#fff`                    | `#000`              | Titles and main text                                       |
| `--muted-foreground` | `#b8b8b8`                 | `#474747`           | Metadata, help text, and idle controls                     |
| `--border`           | `rgb(255 255 255 / 0.16)` | `rgb(0 0 0 / 0.16)` | 1px separators and panel outlines                          |
| `--primary`          | `#fff`                    | `#000`              | Fill of the one main action in a view                      |
| `--secondary`        | `#1a1a1a`                 | `#ebebeb`           | Fill of other buttons and chips                            |
| `--accent-text`      | `#fff`                    | `#000`              | Accent as text: active item, playing track                 |
| `--ring`             | `#fff`                    | `#000`              | Focus outline                                              |
| `--text-danger`      | `#f87171`                 | `#b91c1c`           | Errors and destructive text                                |

- A theme sets four colours: `--background`, `--foreground`, `--primary`, and `--primary-foreground`. `styles/themes.css` mixes every other shade from them. Do not add a colour that a mix can provide.
- `data-theme` names the theme. `data-mode` is `light` or `dark`, computed from the background. Style against `data-mode`, never against a list of themes.
- `js/tests/themes.test.js` keeps text at a contrast of 4.5 or more in every theme.
- `--surface-hover` and `--surface-active` mix the foreground into the surface, so they follow any theme, including community themes.
- `--inverse-surface` and `--inverse-text` colour active blocks: swapped in the black and white themes, tinted with the accent in the others. `--inverse-row-*` does the same for the playing row.
- `--art-filter` turns artwork grey. **Settings > Appearance** has a switch for it.
- `--font-display` is Archivo at expanded width, for the wordmark and titles. Everything else uses Inter. A custom font replaces both.
- Text sizes: `--text-xs` 12px, `--text-sm` 14px, `--text-base` 16px, `--text-lg` 20px, `--text-xl` 28px, `--text-2xl` 40px. Page titles use `--text-xl`, section titles `--text-lg`.
- Spacing: `--space-1` to `--space-16`, multiples of 4px. Pages use `--page-gutter`.
- Shape: the radius tokens are 0, and 6px, 10px, 16px, and pill-shaped with Rounded Corners. Every new element uses one of them. `--radius-round` is for circles.
- Controls are `--control-height` tall: 40px, and 44px at 768px and below or on touch devices.
- Layers use the `--z-*` scale, from `--z-sticky` to `--z-tooltip`.
- Breakpoints: 480px, 768px (mobile layout), 1024px, and 1280px. Use no others.

## Components

| Component                                          | Where                                                                                | Rule                                                                                                                                                          |
| :------------------------------------------------- | :----------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Buttons                                            | `.btn-primary`, `.btn-secondary`, `.btn-text`, `.btn-icon`, `.btn-danger`            | One `.btn-primary` per view. An icon button that is switched on inverts. Icon buttons need an `aria-label`. `.btn-danger` appears only inside a confirmation. |
| Tabs                                               | `.search-tabs`, `.settings-tabs`                                                     | The active tab inverts and stands on a hairline. Tabs scroll sideways on narrow screens.                                                                      |
| Chips                                              | `.filter-chip`                                                                       | Filter the current view. Chips never navigate.                                                                                                                |
| Page header                                        | `.detail-header`, plain `h1` on main pages                                           | The title matches its navigation label. At 768px and below, artwork and text are centred on detail pages.                                                     |
| Rows and cards                                     | [js/ui/trackRows.js](js/ui/trackRows.js), [js/ui/mediaCards.js](js/ui/mediaCards.js) | All secondary actions sit in the one menu, which the three-dot button and right-click both open.                                                              |
| Selection bar                                      | `.selection-bar`                                                                     | Replaces per-row actions while tracks are selected. A track's selection button appears on keyboard focus.                                                     |
| Notices                                            | [js/notifications.js](js/notifications.js)                                           | The only notification system. Errors can carry a report link under the text.                                                                                  |
| Empty, missing, and unavailable pages              | `.empty-state`, `#page-not-found`, `#page-unavailable`                               | State what happened and offer one way forward.                                                                                                                |
| Select, dialog, tooltip, colour picker, disclosure | [js/ui/components/](js/ui/components/index.ts)                                       | Replace every native control. Do not add `alert()`, bare `<select>` popups, `<details>`, or `title` attributes.                                               |

## Patterns

- **One home per destination.** On desktop the sidebar holds places, and the top bar holds search, Jump To, and account. On mobile four bottom tabs replace both, and More holds the rest. Do not add a second link to a place that the navigation already shows.
- **One sort and filter button per list.** `setupListControls` in [js/ui/listControls.js](js/ui/listControls.js) opens a panel with a text filter, the order, and filters, and offers only what the items have values for. The button never gets a row of its own: put an element named `<list id>-controls` in a row that exists, and on pages with tabs it joins the tab row by itself. It is highlighted while it hides something. Do not build another sort menu.
- **The waveform belongs to the current song.** The player shows it. Lists do not. Tempo and key columns are hidden on phones, but the list can still be sorted by them.
- **One control per action.** A view shows an action once, and the row menu holds the rest.
- **Say it once.** A row leaves out what the page already states: an artist's own page names only guests, and an album page has no album column. Rows have no play icon, because the title plays the song, and no FLAC badge, because nearly every song is FLAC. Only exceptions are marked.
- **Solid colour by default.** Gradients, glass, and glow belong to Liquid Glass in `styles/looks.css` and appear nowhere else. The equalizer graph and the visualizers draw data and are an exception.
- **Glass floats.** Bars, panels, menus, and dialogs are glass, and the page scrolls under them. Rows and cards inside the page are not, because a filter on each would slow long lists.
- **Space separates, then hairlines.** There are no heavy rules under headings or tabs. A separator is 1px of `--border`. Space inside a group is at most half the space between groups. Cards are never nested.
- **Escape closes one layer at a time**: dialog, then side panel, then full-screen player.
- **Motion** lasts 150ms or 220ms, only to show a state change, and stops under `prefers-reduced-motion`.
- **Icons** come from `lucide-static`, and brand icons from `simple-icons` or `images/`. Use a semantic icon alongside the label for actions and categories. Give icon-only actions an accessible name and a tooltip.

### Keyboard Navigation

- The first Tab reaches Skip to Main Content. In-app navigation moves focus to the new page title.
- Left and Right move between tabs. Home and End reach the first or last tab. Enter or Space opens the focused tab.
- Track title buttons play their track. The selection button uses Space or Enter. Media menus use Up, Down, Home, and End. Escape closes a menu and returns focus to its opener.
- Player sliders use arrow keys for small steps, Page Up and Page Down for larger steps, and Home and End for the limits. In the queue, Alt + Up or Down moves the focused track one position.
- `Ctrl+K` opens the command palette, also from a text field. The Jump To button shows these keys, so people learn them there.
- `F` toggles full screen, `?` lists all shortcuts, and the digits open Home, Search, the library tabs, Recently Played, Listening Stats, and Settings.
- A new action gets an entry in `DEFAULT_SHORTCUTS`, which also adds it to the palette. A new page goes into [js/pageIndex.js](js/pageIndex.js). Tabs of the library and settings are found by themselves.
- `E` opens the Studio, `,` and `.` change the pitch, `-` and `=` change the speed, and `B` marks or clears a loop. All shortcuts can be changed in the shortcuts dialog.
- The Queue, Lyrics, and Studio panels place focus on their heading when opened. Left and Right resize the desktop panel when its separator has focus.
- Tooltips appear on keyboard focus and pointer hover. Escape dismisses the tooltip, and the pointer can move onto its content. Tooltips use the shared opacity transition and respect reduced motion.

### Text

- All user-facing text is in Title Case: labels, descriptions, notices, placeholders, tooltips, and `aria-label`.
- These words stay lowercase inside a phrase: a, an, the, and, but, or, nor, for, from, of, on, in, to, at, by, as, per, via, vs, with.
- Names, lyrics, user content, code, URLs, and units keep their own form.
- Use US spelling, curly quotes, and an ellipsis character. Use no exclamation marks.
- Errors say what went wrong and what to do next.
- Counts go through `formatCount(n, 'Track')`, which handles the plural.
- `node scripts/audit_copy_case.mjs` lists candidates that break the rule.

## Looks

- A look in **Settings > Appearance** sets colours, corners, artwork, and glass in one click. `LOOKS` in [js/storage/appearance.js](js/storage/appearance.js) lists them. Three switches change one part each, and Colors Only keeps the rest.
- A custom theme has two inputs, background and accent. [js/storage/themeColors.js](js/storage/themeColors.js) picks readable text for them.
- Looks named after other music apps copy the colours only. They use no logos, fonts, or artwork of those apps.
- Liquid Glass blurs in every browser. In Chromium [js/liquidGlass.js](js/liquidGlass.js) also bends the page along the edge of each bar.
- Turn Off Blur Effects makes glass nearly solid. The reduced transparency setting of the system does not, because glass is off until someone picks it.

## Decisions

- Removed the 2px white rules under section titles, tabs, and the player: at full contrast they drew more attention than the content.
- Two colours for a custom theme instead of seven: people had to keep the shades consistent by hand, and unreadable combinations were easy to make.
- Title Case everywhere, descriptions included: the product owner chose it as the house style over the common sentence-case convention.
- One shell colour instead of a framed stage: the frame, the stage, and the cards gave each screen three competing backgrounds.
- Black and white instead of a green accent, pills, and rounded cards: that combination read as a copy of Spotify, and the name already describes a stronger identity.
- Discover is part of Home and Search: new and trending music opens Home for everyone, and genre tiles sit in Search. `/discover` redirects to Home.
- `--primary` and `--accent-text` stay separate: community themes can use a hue that works as a fill but not as text.
- Album-art colours, the visualizer, and the CD cover are off by default: they override the theme, so the listener opts in.
- Patterns taken from shipping music and work apps are recorded in [RESEARCH.md](RESEARCH.md#interface-references-2026-12-13).
- Screenshots in [docs/screenshots](docs/screenshots) show 15 main, system, and empty-state screens at 375px, 768px, and 1440px in both themes. Use `scripts/capture_screenshots.mjs` with `--routes` to recapture a screen after a visual change, and with `--gallery docs/screenshots/themes` for Home in every theme, which the README shows. `scripts/capture_readme_art.mjs` makes the other README pictures in [docs/brand](docs/brand).
