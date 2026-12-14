# Design

Purpose: how the UI looks and behaves. Read when: changing any user-facing UI, text, theme token, layout rule, or accessible control.
Last verified: 2026-12-14.

The interface is one flat, solid surface. Album art supplies the colour, hairline borders separate regions, and a single accent marks the main action and the current location.

## Tokens

[styles/tokens.css](styles/tokens.css) is the only place for raw values. Components use tokens, so every theme and scale change stays in one file.

| Token                | Black Theme               | White Theme         | Role                                                       |
| :------------------- | :------------------------ | :------------------ | :--------------------------------------------------------- |
| `--background`       | `#111`                    | `#fff`              | Whole shell: page, sidebar, top bar, and mobile navigation |
| `--card`             | `#181818`                 | `#f4f4f6`           | Panels, dialogs, menus, notices, and the player bar        |
| `--foreground`       | `#f5f5f7`                 | `#111114`           | Titles and main text                                       |
| `--muted-foreground` | `#9e9ea7`                 | `#52525b`           | Metadata, help text, and idle controls                     |
| `--border`           | `rgb(255 255 255 / 0.08)` | `rgb(0 0 0 / 0.09)` | 1px separators and panel outlines                          |
| `--primary`          | `#1ed760`                 | `#1ed760`           | Fill of the one main action in a view                      |
| `--secondary`        | `#222226`                 | `#e8e8ec`           | Fill of other buttons and chips                            |
| `--accent-text`      | `#1ed760`                 | `#117a37`           | Accent as text: active item, playing track                 |
| `--ring`             | `#1ed760`                 | `#117a37`           | Focus outline                                              |
| `--text-danger`      | `#f87171`                 | `#b91c1c`           | Errors and destructive text                                |

- `--surface-hover` and `--surface-active` mix the foreground into the surface, so they follow any theme, including community themes.
- Text sizes: `--text-xs` 12px, `--text-sm` 14px, `--text-base` 16px, `--text-lg` 20px, `--text-xl` 28px, `--text-2xl` 40px. Page titles use `--text-xl`, section titles `--text-lg`.
- Spacing: `--space-1` to `--space-16`, multiples of 4px. Pages use `--page-gutter`.
- Shape: pressable things are pills (`--radius-full`), containers are rounded rectangles (`--radius-sm`, `--radius`, `--radius-lg`).
- Controls are `--control-height` tall: 40px, and 44px at 768px and below or on touch devices.
- Layers use the `--z-*` scale, from `--z-sticky` to `--z-tooltip`.
- Breakpoints: 480px, 768px (mobile layout), 1024px, and 1280px. Use no others.

## Components

| Component                                          | Where                                                                                | Rule                                                                                                              |
| :------------------------------------------------- | :----------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| Buttons                                            | `.btn-primary`, `.btn-secondary`, `.btn-text`, `.btn-icon`, `.btn-danger`            | One `.btn-primary` per view. Icon buttons need an `aria-label`. `.btn-danger` appears only inside a confirmation. |
| Tabs                                               | `.search-tabs`, `.settings-tabs`                                                     | One underline style everywhere. Tabs scroll sideways on narrow screens.                                           |
| Chips                                              | `.filter-chip`                                                                       | Filter the current view. Chips never navigate.                                                                    |
| Page header                                        | `.detail-header`, plain `h1` on main pages                                           | The title matches its navigation label. At 768px and below, artwork and text are centred on detail pages.         |
| Rows and cards                                     | [js/ui/trackRows.js](js/ui/trackRows.js), [js/ui/mediaCards.js](js/ui/mediaCards.js) | All secondary actions sit in the one menu, which the three-dot button and right-click both open.                  |
| Selection bar                                      | `.selection-bar`                                                                     | Replaces per-row actions while tracks are selected. A track's selection button appears on keyboard focus.         |
| Notices                                            | [js/notifications.js](js/notifications.js)                                           | The only notification system. Errors can carry a report link under the text.                                      |
| Empty, missing, and unavailable pages              | `.empty-state`, `#page-not-found`, `#page-unavailable`                               | State what happened and offer one way forward.                                                                    |
| Select, dialog, tooltip, colour picker, disclosure | [js/ui/components/](js/ui/components/index.ts)                                       | Replace every native control. Do not add `alert()`, bare `<select>` popups, `<details>`, or `title` attributes.   |

## Patterns

- **One home per destination.** On desktop the sidebar holds places, and the top bar holds search and account. On mobile five bottom tabs replace both, and More holds the rest. Do not add a second link to a place that the navigation already shows.
- **One control per action.** A view shows an action once, and the row menu holds the rest.
- **Solid colour only.** No gradients, glass, or glow. The equalizer graph and the visualizers draw data and are the only exception.
- **Space separates, then borders.** Space inside a group is at most half the space between groups. Cards are never nested.
- **Escape closes one layer at a time**: dialog, then side panel, then full-screen player.
- **Motion** lasts 150ms or 220ms, only to show a state change, and stops under `prefers-reduced-motion`.
- **Icons** come from `lucide-static`, and brand icons from `simple-icons` or `images/`. Use a semantic icon alongside the label for actions and categories. Give icon-only actions an accessible name and a tooltip.

### Keyboard Navigation

- The first Tab reaches Skip to Main Content. In-app navigation moves focus to the new page title.
- Left and Right move between tabs. Home and End reach the first or last tab. Enter or Space opens the focused tab.
- Track title buttons play their track. The selection button uses Space or Enter. Media menus use Up, Down, Home, and End. Escape closes a menu and returns focus to its opener.
- Player sliders use arrow keys for small steps, Page Up and Page Down for larger steps, and Home and End for the limits. In the queue, Alt + Up or Down moves the focused track one position.
- The Queue and Lyrics panels place focus on their heading when opened. Left and Right resize the desktop panel when its separator has focus.
- Tooltips appear on keyboard focus and pointer hover. Escape dismisses the tooltip, and the pointer can move onto its content. Tooltips use the shared opacity transition and respect reduced motion.

### Text

- All user-facing text is in Title Case: labels, descriptions, notices, placeholders, tooltips, and `aria-label`.
- These words stay lowercase inside a phrase: a, an, the, and, but, or, nor, for, from, of, on, in, to, at, by, as, per, via, vs, with.
- Names, lyrics, user content, code, URLs, and units keep their own form.
- Use US spelling, curly quotes, and an ellipsis character. Use no exclamation marks.
- Errors say what went wrong and what to do next.
- Counts go through `formatCount(n, 'Track')`, which handles the plural.
- `node scripts/audit_copy_case.mjs` lists candidates that break the rule.

## Decisions

- Title Case everywhere, descriptions included: the product owner chose it as the house style over the common sentence-case convention.
- One shell colour instead of a framed stage: the frame, the stage, and the cards gave each screen three competing backgrounds.
- `--primary` and `--accent-text` are separate: green passes contrast as a fill under dark text, but not as text on white.
- Album-art colours, the visualizer, and the CD cover are off by default: they override the theme, so the listener opts in.
- Patterns taken from shipping music and work apps are recorded in [RESEARCH.md](RESEARCH.md#interface-references-2026-12-13).
- Screenshots in [docs/screenshots](docs/screenshots) show 15 main, system, and empty-state screens at 375px, 768px, and 1440px in both themes. Use `scripts/capture_screenshots.mjs` with `--routes` to recapture a screen after a visual change.
