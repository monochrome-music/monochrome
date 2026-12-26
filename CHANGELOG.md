# Changelog

Purpose: what changed for users. Read when: tracing interface behaviour or preparing a release.
Last verified: 2026-12-22.

## Unreleased

### Added

- Jump To Button in the Top Bar. It Opens the Command Palette, Which Now Reaches Every Page, Library Tab, and Settings Tab, and Finds Playlists, Music on the Device, and Settings.
- Shortcuts for Full Screen, Every Main Page, the Current Song, the Sleep Timer, the Sidebar, and More. Press ? for the List.
- Tempo and Key for Streamed Songs and Songs on the Device, Looked Up Online.
- A Sort and Filter Button for Library, Album, Playlist, Artist, Podcast, Search, Recently Played, and Unreleased Lists, With Tempo, Key, Genre, Length, Year, and Quality Where Known.
- One-Click Looks With the Colors of Spotify, Apple Music, YouTube Music, Tidal, Amazon Music, Deezer, and SoundCloud.
- Switches for Rounded Corners, Black and White Artwork, and Liquid Glass.
- Local Library With Several Music Folders, Albums, Artists, Songs, Filtering, and Results in Search. Firefox and Safari Can Add Folders Until the Page Reloads.
- Studio Panel With Speed, Pitch, Fine Tune, Natural Voice, Vocal Reduction, Reverb, Balance, Section Loops, Skip Length, and Ten Presets.
- Studio Settings Can Be Remembered per Track, and Podcasts Keep Their Own.
- Shortcuts for the Studio, Pitch, Speed, and Loops.
- Listening Stats Page and Links That Start at the Current Time.
- Videos Tab in Search.
- Page Titles, Descriptions, Structured Data, FAQ, Sitemap, and an AI Guide File From One Shared Source.
- Lucide Icons for Tabs, Settings Groups, Media Menus, and More Common Actions.
- Keyboard Controls for Track Playback and Selection, Queue Reordering, Player Sliders, and Panel Resizing.

### Changed

- Assigning Keys That Another Action Uses Removes Them From That Action and Says So.
- The Chosen Order of Older Playlists Starts Again From Playlist Order.
- Custom Themes Need Two Colors Instead of Seven. Every Other Shade Is Computed and Stays Readable. Older Custom Themes Keep Their Background and Main Color.
- The White Bars Under Headings, Tabs, and the Player Are Now Thin Hairlines or Gone.
- New Black and White Identity With Square Shapes, Inverted Active Items, a New Player Bar, and Grayscale Artwork That Can Be Turned Off.
- Discover Is Part of Home and Search. Old Links Redirect.
- Artist Search Results Use Large Tiles With Full Names.
- Playback Speed Moved From Settings to the Studio and Ranges From 0.25x to 4x.

### Removed

- Play Icons and FLAC Badges on Every Track Row, the Welcome Banner on Home, and Artist Names on the Artist’s Own Page.

### Fixed

- The Docker Version Applies the Saved Theme, Loads Its Fonts and Charts, Uses the Configured Account Server, and Can Run the Playback Check.
- The Waveform in the Player Is Visible in Every Theme.
- Community Themes in the New Store Format Show Their Colors and Apply Again.
- Search Suggestions No Longer Open Over the Results After Enter.
- Songs From the Device Stay Playable From the Queue and History After a Reload.
- Trending Music Loads in Countries Where the Chart Service Sends Empty Lists.
- Links to Artists and Albums From Older Saved Tracks No Longer Fail.
- Plays by a Track’s Main Artist Are Counted Once.
- ZIP and Folder Downloads Preserve Word-Level Timing in TTML Sidecars When the Lyrics Panel Has Loaded Word-Synced Lyrics.
- Playback Errors Distinguish Device Playback Failures From Unavailable Tracks.
- Skip to Main Content Stays on the Current Page. In-App Navigation Moves Focus to the Destination.
- Tabs, Media Menus, Dialogs, and Player Panels Manage Keyboard Focus More Consistently.
- Tooltips Appear on Keyboard Focus and Remain Visible When Hovered. Mute Controls Announce the Current Action.

### Security

- Community Themes Can No Longer Load Files From Unknown Sites. Themes That Used a Stylesheet Outside Google Fonts Show the Default Font.
- Uploaded Pictures Are Checked by Their Content, and Expired Sessions Are Refused by the Server.
- Require Vite 7.3.8 or Later in the 7.x Series to Fix a Development Server Vulnerability.
- Update Locked Dependencies and Run the Production Audit Against the Committed Bun Lockfile.
