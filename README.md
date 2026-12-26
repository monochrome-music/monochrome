<p align="center">
  <img src="docs/brand/hero.png" alt="Monochrome playing an album on a computer and on a phone, in black and white" width="100%">
</p>

<h3 align="center">A free music player that lives in your browser.</h3>

<p align="center">
  Stream in high quality, play the music you already own, and sing along with the lyrics.<br>
  No ads. No account needed.
</p>

<p align="center">
  <a href="#get-started"><b>Get Started</b></a> &nbsp;&bull;&nbsp;
  <a href="#make-it-yours"><b>Themes</b></a> &nbsp;&bull;&nbsp;
  <a href="#questions"><b>Questions</b></a> &nbsp;&bull;&nbsp;
  <a href="#for-developers"><b>For Developers</b></a>
</p>

## Play With the Sound

Slow a song down. Sing it in your own key. Turn the vocals down for karaoke, or loop the hard part until you can play it. **Studio** has ten ready-made presets, and it can remember your settings for each song.

<img src="docs/brand/studio.png" alt="The Studio panel beside a playing song, with presets such as Lower Voice, Nightcore, and Karaoke above the speed and pitch sliders" width="100%">

## Follow Every Word

Lyrics move with the music, line by line or word by word. You can also translate them, or show them in the Latin alphabet.

<img src="docs/brand/lyrics.png" alt="The lyrics panel with the current line in bright text" width="100%">

## Bring Your Own Music

Choose a music folder and Monochrome sorts it into albums, artists, and songs, covers included. Your files stay on your device and are never uploaded.

<img src="docs/brand/library.png" alt="A library of six colourful albums from a folder on the device" width="100%">

## Make It Yours

Black and white is only the start. Pick a look with the colours of another music app, choose from 17 themes, or make your own from two colours.

<img src="docs/brand/looks.png" alt="The same library in six looks: black, green, red glass, black with cyan, purple, and white" width="100%">

<details>
<summary><b>See All 17 Themes</b></summary>
<br>

| Monochrome (Default)                                                         | Spotify                                                                | Apple Music                                                                    |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| ![Home in the Monochrome theme](docs/screenshots/themes/home-monochrome.png) | ![Home in the Spotify theme](docs/screenshots/themes/home-spotify.png) | ![Home in the Apple Music theme](docs/screenshots/themes/home-apple-music.png) |

| YouTube Music                                                                      | Tidal                                                              | Amazon Music                                                                     |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| ![Home in the YouTube Music theme](docs/screenshots/themes/home-youtube-music.png) | ![Home in the Tidal theme](docs/screenshots/themes/home-tidal.png) | ![Home in the Amazon Music theme](docs/screenshots/themes/home-amazon-music.png) |

| Deezer                                                               | SoundCloud                                                                   | White                                                              |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Home in the Deezer theme](docs/screenshots/themes/home-deezer.png) | ![Home in the SoundCloud theme](docs/screenshots/themes/home-soundcloud.png) | ![Home in the White theme](docs/screenshots/themes/home-white.png) |

| Dark                                                             | Ocean                                                              | Purple                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| ![Home in the Dark theme](docs/screenshots/themes/home-dark.png) | ![Home in the Ocean theme](docs/screenshots/themes/home-ocean.png) | ![Home in the Purple theme](docs/screenshots/themes/home-purple.png) |

| Forest                                                               | Mocha                                                              | Macchiato                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| ![Home in the Forest theme](docs/screenshots/themes/home-forest.png) | ![Home in the Mocha theme](docs/screenshots/themes/home-mocha.png) | ![Home in the Macchiato theme](docs/screenshots/themes/home-machiatto.png) |

| Frappé                                                               | Latte                                                              |     |
| -------------------------------------------------------------------- | ------------------------------------------------------------------ | --- |
| ![Home in the Frappé theme](docs/screenshots/themes/home-frappe.png) | ![Home in the Latte theme](docs/screenshots/themes/home-latte.png) |     |

</details>

## And There Is More

|                                                                                               |                                                                                                 |
| :-------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| **Listen Together**<br>Start a party, and everyone hears the same song at the same time.      | **Podcasts**<br>Browse shows and play full episodes at the speed you like.                      |
| **Take It With You**<br>Download songs, albums, and playlists with covers and lyrics.         | **Tune Your Headphones**<br>Use the equalizer, with ready-made corrections for many headphones. |
| **See Your Habits**<br>Your top songs, top artists, and listening time, kept in your browser. | **Find Things Quickly**<br>Press `Ctrl+K` to jump to any page, or sort songs by tempo and key.  |

## Get Started

**Want to listen right now?** Open [monochrome.st](https://monochrome.st). There is nothing to install. It is run by the [original Monochrome project](https://github.com/monochrome-music/monochrome), so it looks different and does not have everything shown on this page.

**Want the version on this page?** Run it on your own computer:

1. Install [Node.js](https://nodejs.org/) 22 or newer.
2. [Download this project](https://github.com/parthmital/monochrome/archive/refs/heads/main.zip) and unzip it.
3. Open a terminal in the unzipped folder, type `npm run dev`, and press Enter.

The first start takes a few minutes. Monochrome then opens in your browser.

> [!NOTE]
> On your own computer you can browse the catalogue and play your own music files. Online songs do not play there, because the streaming service only accepts approved websites.

## Questions

**Is it really free?**
Yes. Every feature is free, and there are no ads.

**Do I need an account?**
No. You can search, play, and save music without one. An account only keeps your library the same on all your devices.

**Which devices does it work on?**
Any phone, tablet, or computer with a current browser.

**How good is the sound?**
Up to 24-bit Hi-Res FLAC where the source offers it, which is more detail than a CD holds. On a slow connection you can pick a lower quality.

**What happens to my music files?**
They stay on your device. To find lyrics, tempo, and key, Monochrome looks up the song by its title, artist, or recording code.

## For Developers

Monochrome is open source, and contributions are welcome. Start with the [development guide](docs/DEVELOPMENT.md) and [how to contribute](CONTRIBUTING.md).

<details>
<summary><b>All Documentation</b></summary>
<br>

| Document                                   | Question It Answers                                                                      |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, configuration, server routes, scripts, tests, deployment, and troubleshooting     |
| [AGENTS.md](AGENTS.md)                     | Everyday build/test commands, naming table, architecture boundaries, and project gotchas |
| [ARCHITECTURE.md](ARCHITECTURE.md)         | Module responsibilities, allowed dependencies, and cycle/chunk rules                     |
| [DATABASE.md](DATABASE.md)                 | IndexedDB `MonochromeDB` stores, PocketBase schema, sync invariants, and migrations      |
| [DESIGN.md](DESIGN.md)                     | Tokens, components, layout patterns, and text rules                                      |
| [CHANGELOG.md](CHANGELOG.md)               | What changed for users                                                                   |
| [SECURITY.md](SECURITY.md)                 | Threat model, security controls, verified findings, and credential rotation notes        |
| [RESEARCH.md](RESEARCH.md)                 | Evidence and rationale behind stack, UI primitive, and sanitiser choices                 |
| [CONTRIBUTING.md](CONTRIBUTING.md)         | Contributor setup, branch workflow, and commit formatting rules                          |
| [DOCKER.md](DOCKER.md)                     | Docker Compose profiles (`monochrome`, `pocketbase`, `dev`) and reverse-proxy overrides  |
| [INSTANCES.md](INSTANCES.md)               | Official vs unofficial hosted Monochrome instances                                       |
| [THEME_GUIDE.md](THEME_GUIDE.md)           | Reference CSS custom properties for community theme authors                              |

</details>

## Licence

[Apache License 2.0](license). The songs, artists, and covers in the large pictures are made up for demonstration. Names of other music apps belong to their owners, and Monochrome is not connected to them.
