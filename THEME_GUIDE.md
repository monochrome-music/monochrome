# Monochrome Theme Guide

Purpose: reference for creating, previewing, and publishing custom CSS themes in Monochrome. Read when: authoring community themes or adding new CSS tokens to `styles/tokens.css`.
Last verified: 2026-12-13.

## Getting Started

Custom themes override CSS custom properties inside a `:root` block. Notice that interactive accent text (`--accent-text`) and primary buttons (`--primary` / `--primary-foreground`) are defined independently so text remains readable on both dark and light backgrounds.

```css
:root {
    --background: #111;
    --foreground: #f5f5f7;
    --card: #181818;
    --card-foreground: #f5f5f7;
    --primary: #1ed760;
    --primary-foreground: #060606;
    --secondary: #222226;
    --secondary-foreground: #e4e4e7;
    --muted: #1e1e22;
    --muted-foreground: #9e9ea7;
    --border: rgb(255 255 255 / 0.08);
    --input: #1b1b1e;
    --highlight: #1ed760;
    --accent-text: #1ed760;
    --ring: #1ed760;
    --radius: 8px;
    --font-family: 'Inter', sans-serif;
}
```

## CSS Variables Reference

| Variable                 | Description                                                                  |
| :----------------------- | :--------------------------------------------------------------------------- |
| `--background`           | Background of the whole shell: page, sidebar, top bar, and mobile navigation |
| `--foreground`           | Primary body text and headings                                               |
| `--card`                 | Background of panels, dialogs, menus, notices, and the player bar            |
| `--card-foreground`      | Text color inside cards                                                      |
| `--primary`              | Primary CTA fill and play button fill                                        |
| `--primary-foreground`   | Text and icons placed on `--primary`                                         |
| `--secondary`            | Secondary button and control fill                                            |
| `--secondary-foreground` | Text color on secondary elements                                             |
| `--muted`                | Subtle container background fill                                             |
| `--muted-foreground`     | Secondary metadata, timestamps, and labels                                   |
| `--border`               | Hairline borders and panel dividers                                          |
| `--input`                | Fill of text fields                                                          |
| `--highlight`            | Active indicator fill, equalizer bars, and progress fill                     |
| `--accent-text`          | Accessible accent text color (`#117a37` in light mode)                       |
| `--ring`                 | `:focus-visible` focus outline color                                         |
| `--radius`               | Corner radius of cards, rows, and artwork (for example `8px` or `0px`)       |
| `--font-family`          | Font stack (validated by `js/security.js` for safe CSS values)               |

Hover and pressed surfaces (`--surface-hover`, `--surface-active`) are mixed from `--foreground`, so a theme does not need to set them. Use solid colours. The interface has no gradients.

## Using the Theme Editor

1. Open **Settings > Appearance** and select **Open Theme Store**.
2. Switch to the **Upload** tab.
3. Set theme colors with the color pickers and dropdowns, or select **Insert Template** to load the starter `:root` block.
4. Select **Preview** to test contrast and styling in place before saving or publishing.

## Uploading Themes

1. Enter a unique theme name and description.
2. Optionally supply an author website link (signed-in profiles link automatically).
3. Submit **Upload Theme**. Uploaded themes are sanitized by `sanitizeThemeCss` in [js/security.js](js/security.js) before rendering for community users.
