# Monochrome Theme Guide

Purpose: reference for creating, previewing, and publishing custom CSS themes in Monochrome. Read when: authoring community themes or adding a theme variable to `styles/themes.css`.
Last verified: 2026-12-22.

## Pick Two Colors

1. Open **Settings > Appearance** and select **Custom** under **Colors Only**.
2. Choose a background and an accent. The change is live and is saved as you go.

Text, borders, cards, and hover shades are computed from the two, and text always stays readable.

## Write a Theme

A shared theme is a `:root` block. Four colors are enough:

```css
:root {
    --background: #14121f;
    --foreground: #fff;
    --primary: #ffb000;
    --primary-foreground: #000;
}
```

| Variable               | Description                                                                  |
| :--------------------- | :--------------------------------------------------------------------------- |
| `--background`         | Background of the whole shell: page, sidebar, top bar, and mobile navigation |
| `--foreground`         | Body text and headings                                                       |
| `--primary`            | Accent: main button, play button, switches, and the tint of active items     |
| `--primary-foreground` | Text and icons placed on `--primary`                                         |

## Optional Overrides

[styles/themes.css](styles/themes.css) mixes these from the four colors above. Set one only when the mix does not suit the theme.

| Variable                                 | Description                                                |
| :--------------------------------------- | :--------------------------------------------------------- |
| `--card`                                 | Panels, dialogs, menus, and notices                        |
| `--secondary`                            | Secondary buttons and chips                                |
| `--muted-foreground`                     | Metadata, timestamps, and help text                        |
| `--border`                               | Hairlines and panel outlines                               |
| `--accent-text`                          | Accent as text. It must stay readable on `--background`    |
| `--inverse-surface`, `--inverse-text`    | Active items: current page, tab, and chip                  |
| `--radius-sm`, `--radius`, `--radius-lg` | Corners of small parts, rows and artwork, and panels       |
| `--font-family`, `--font-display`        | Font stacks, validated by [js/security.js](js/security.js) |

- A theme without radius variables follows the Rounded Corners switch of the listener.
- Liquid Glass and Black and White Artwork are choices of the listener, and work with every theme.

## Using the Theme Editor

1. Open **Settings > Appearance** and select **Open Theme Store**.
2. Switch to the **Upload** tab and choose a background and an accent. The CSS is filled in for you and can be edited.
3. Select **Preview** to check the theme before publishing it.

## Uploading Themes

1. Enter a unique theme name and description.
2. Optionally supply an author website link (signed-in profiles link automatically).
3. Submit **Upload Theme**. Uploaded themes are sanitized by `sanitizeThemeCss` in [js/security.js](js/security.js) before rendering for community users.
