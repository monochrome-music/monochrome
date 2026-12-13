import type { FavoriteKind, FavoriteItems } from '../types';
import { setFavorite } from '../storage/favorites';
import { createPlaylist } from '../storage/playlists';
import type { CsvImportResult } from './csv-import';

interface LibraryImportOptions {
    favoriteTracks?: boolean;
    favoriteAlbums?: boolean;
    favoriteArtists?: boolean;
    onProgress?: (progress: { action: 'track' | 'album' | 'artist' | 'playlist'; item: string }) => void;
}

interface Tally {
    added: number;
    failed: number;
}

export interface LibraryImportResult {
    tracks: Tally;
    albums: Tally;
    artists: Tally;
    playlists: { created: number; tracksAdded: number; failed: number };
}

type LibraryKind = Extract<FavoriteKind, 'track' | 'album' | 'artist'>;

const addFavorites = async <K extends LibraryKind>(
    kind: K,
    items: readonly FavoriteItems[K][],
    favoriteAll: boolean,
    flagged: Set<string>,
    label: (item: FavoriteItems[K]) => string,
    onProgress: LibraryImportOptions['onProgress']
): Promise<Tally> => {
    const tally: Tally = { added: 0, failed: 0 };
    const seen = new Set<string>();
    for (const item of items) {
        if (!seen.has(item.id)) {
            seen.add(item.id);
            if (favoriteAll || flagged.has(item.id)) {
                try {
                    await setFavorite(kind, item, true);
                    tally.added++;
                } catch {
                    tally.failed++;
                }
            }
        }
        onProgress?.({ action: kind, item: label(item) });
    }
    return tally;
};

export const importToLibrary = async (
    result: CsvImportResult,
    { favoriteTracks = true, favoriteAlbums = true, favoriteArtists = true, onProgress }: LibraryImportOptions = {}
): Promise<LibraryImportResult> => {
    const tracks = await addFavorites(
        'track',
        result.tracks,
        favoriteTracks,
        result.favorites.track,
        (t) => t.title,
        onProgress
    );
    const albums = await addFavorites(
        'album',
        result.albums,
        favoriteAlbums,
        result.favorites.album,
        (a) => a.title,
        onProgress
    );
    const artists = await addFavorites(
        'artist',
        result.artists,
        favoriteArtists,
        result.favorites.artist,
        (a) => a.name,
        onProgress
    );
    const playlists = { created: 0, tracksAdded: 0, failed: 0 };
    for (const [name, list] of result.playlists) {
        if (list.length) {
            try {
                await createPlaylist(name, list);
                playlists.created++;
                playlists.tracksAdded += list.length;
            } catch {
                playlists.failed++;
            }
        }
        onProgress?.({ action: 'playlist', item: name });
    }
    return { tracks, albums, artists, playlists };
};
