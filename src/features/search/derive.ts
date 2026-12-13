import type { Album, Artist, Id, Track } from '@/engine/types';

export const artistsFromTracks = (tracks: readonly Track[]): Artist[] => {
    const found = new Map<Id, Artist>();
    for (const ref of tracks.flatMap((track) => track.artists)) {
        if (found.has(ref.id)) continue;
        found.set(ref.id, {
            kind: 'artist',
            id: ref.id,
            name: ref.name,
            picture: ref.picture ?? null,
            banner: null,
            biography: null,
            genres: [],
        });
    }
    return [...found.values()];
};

export const albumsFromTracks = (tracks: readonly Track[]): Album[] => {
    const found = new Map<Id, Album>();
    for (const track of tracks) {
        const { album } = track;
        if (!album || found.has(album.id)) continue;
        found.set(album.id, {
            kind: 'album',
            id: album.id,
            title: album.title,
            artist: track.artist,
            artists: track.artists,
            cover: album.cover,
            explicit: track.explicit,
            releaseDate: album.releaseDate,
            numberOfTracks: 0,
            type: 'ALBUM',
            upc: null,
            label: album.label,
            copyright: album.copyright,
            copyrights: [],
            description: null,
        });
    }
    return [...found.values()];
};
