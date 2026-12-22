# Database

Purpose: what data is stored and which rules hold. Read when: changing schema, queries, migrations, or data access.
Last verified: 2026-12-22.

## Stores

| Store                        | Engine and Version       | What It Holds                                                                                                                           | Where Configured                                        |
| ---------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `MonochromeDB`               | Browser IndexedDB `v11`  | Liked tracks/albums/artists/playlists/mixes/videos, play history, local playlists, folders, pins, settings                              | `js/db.js`                                              |
| Web Storage (`localStorage`) | Browser `localStorage`   | Theme tokens, scrobbler keys, audio DSP/equaliser presets, Studio settings (also per track), listening statistics, instance preferences | `js/storage/`                                           |
| PocketBase backend           | PocketBase SQLite schema | Cross-device account records, profiles, library items, playlists, folders, theme store                                                  | `database/pb_schema.json` & `docker/docker-compose.yml` |

## Entities

Client storage uses 11 IndexedDB object stores in [js/db.js](js/db.js):

- `favorites_tracks` (`keyPath: id`), `favorites_videos` (`keyPath: id`), `favorites_albums` (`keyPath: id`), `favorites_artists` (`keyPath: id`), `favorites_playlists` (`keyPath: uuid`), `favorites_mixes` (`keyPath: id`), each indexed on `addedAt`.
- `history_tracks` (`keyPath: timestamp`, unique `timestamp` index), `user_playlists` (`keyPath: id`, `createdAt` index), `user_folders` (`keyPath: id`, `createdAt` index), `pinned_items` (`keyPath: id`, `pinnedAt` index), and key/value `settings` (`keyPath` omitted).

Server account sync uses 10 PocketBase collections defined in [database/pb_schema.json](database/pb_schema.json):

- Identity and social: `app_users`, `profiles`.
- Library and playback: `library_items`, `history_items`, `playlists`, `playlist_tracks`, `folders`, `folder_playlists`, `favorite_albums`.
- Community customization: `themes`.

The `settings` store also holds the local library: `local_folders` (folder handles), `local_index_<id>` (tags and covers per folder), and `local_folder_handle` (download folder). [js/localLibrary.js](js/localLibrary.js) owns the first two. `sound_data` covers any song: tempo and key per ISRC, or since when a song is unknown, asked again after 30 days. [js/soundData.js](js/soundData.js) owns it. Raise `RECORD_VERSION` in `js/localLibrary.js` when records gain a tag, so every file is read once more.

## Invariants

- **Local files stay local**: tracks with an ID starting with `local-` are never synced to an account. Their cover addresses last for one visit, so saved copies go through `localLibrary.refresh`.
- **Valid IndexedDB keys**: `isValidIDBKey` in `js/db.js` guards writes so `null`, `NaN`, or non-key values cannot abort transactions.
- **Minified sync payloads**: `minifyLibraryItem` in `js/accounts/syncUtils.js` normalises library and playlist track records symmetrically across IndexedDB (`js/db.js`) and PocketBase (`js/accounts/pocketbase.js`).
- **Safe relaxed literal recovery**: `parseRelaxedContainerLiteral` in `js/security.js` parses historical single-quoted Python repr payloads read from PocketBase while dropping `__proto__`, `constructor`, and `prototype` keys.
- **PocketBase uniqueness constraints**: `database/pb_schema.json` enforces unique pairs on `(owner, item_type, item_id)` (`library_items`), `(owner, client_id)` (`playlists`, `folders`), `(playlist, position)` (`playlist_tracks`), and `(owner, album_id)` (`favorite_albums`).

## Indexes and Queries

- Library timeline views query `favorites_*`, `user_playlists`, `user_folders`, and `pinned_items` via their non-unique timestamp indexes (`addedAt`, `createdAt`, `pinnedAt`).
- Cloud sync queries history in descending chronological order via `idx_history_owner_played_at`, public shared playlists via `idx_playlists_public_updated`, and community themes via `idx_themes_author_updated`.

## Migrations

- **IndexedDB**: increment `this.version` in `MusicDatabase` (`js/db.js`) and handle upgrades idempotently in `request.onupgradeneeded` (v10 removed legacy `track_ratings`). Never delete an existing store without migration logic unless intentionally deprecating stale data.
- **PocketBase**: update `database/pb_schema.json` cleanly via PocketBase Admin UI schema export and test against `docker compose --profile pocketbase up -d`.

## Data Lifecycle

- Multi-tab safety: `adoptConnection` in `js/databaseConnection.js` drops a connection that the browser or another tab closes, and `performTransaction` retries once on `InvalidStateError`.
- Backups and exports: `js/settings/instancesAndData.js` and `js/playlistExport.js` export full library JSON/CSV/M3U backups locally.
- Personal data: `lastfm_username`, scrobbler tokens, and PocketBase credentials remain user-controlled, and users can disconnect integrations or clear data directly from Settings.
