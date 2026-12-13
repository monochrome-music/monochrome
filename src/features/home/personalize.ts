import { smartSeeds } from '@/engine/listening/smart';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Album, Artist, Id, Track } from '@/engine/types';

export interface UserLibrary {
    playlistTracks: readonly Track[];
    favoriteTracks: readonly Track[];
    history: readonly Track[];
    favoriteAlbumIds: ReadonlySet<Id>;
    favoriteArtistIds: ReadonlySet<Id>;
}

export const shuffle = <T>(items: readonly T[], random = Math.random): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j] as T, out[i] as T];
    }
    return out;
};

const uniqueTracks = (tracks: readonly Track[]): Track[] => {
    const seen = new Set<Id>();
    return tracks.filter((track) => !seen.has(track.id) && !!seen.add(track.id));
};

export const buildSeeds = (library: UserLibrary, random = Math.random): Track[] =>
    shuffle(
        uniqueTracks([
            ...shuffle(library.playlistTracks, random).slice(0, 20),
            ...shuffle(library.favoriteTracks, random).slice(0, 20),
            ...shuffle(library.history, random).slice(0, 10),
        ]),
        random
    );

export const homeSeeds = (library: UserLibrary): Track[] => {
    const smart = getSetting(SETTINGS.smartRecommendations) ? smartSeeds(library) : [];
    return smart.length ? smart : buildSeeds(library);
};

const ownedTracks = (library: UserLibrary) => uniqueTracks([...library.favoriteTracks, ...library.playlistTracks]);

export const unknownTracks = (tracks: readonly Track[], library: UserLibrary): Track[] => {
    const known = new Set([...ownedTracks(library), ...library.history].map((track) => track.id));
    return tracks.filter((track) => !known.has(track.id));
};

export const unownedAlbums = (albums: readonly Album[], library: UserLibrary): Album[] => {
    const counts = new Map<Id, number>();
    for (const track of ownedTracks(library)) {
        if (track.album) counts.set(track.album.id, (counts.get(track.album.id) ?? 0) + 1);
    }
    return albums.filter((album) => {
        if (library.favoriteAlbumIds.has(album.id)) return false;
        return !(album.numberOfTracks > 0 && (counts.get(album.id) ?? 0) / album.numberOfTracks > 0.5);
    });
};

export const unfollowedArtists = (artists: readonly Artist[], library: UserLibrary): Artist[] =>
    artists.filter((artist) => !library.favoriteArtistIds.has(artist.id));
