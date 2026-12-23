import type { StoredHistoryEntry } from '../storage/history';
import type { Key, StoredAlbumRef, StoredArtistRef, StoredUserPlaylist } from '../storage/stored';
import type { CloudLibrary } from './cloud';

type Kind = 'track' | 'album' | 'artist';

interface Item {
    id?: Key;
    album?: StoredAlbumRef | null;
    artist?: StoredArtistRef | null;
    artists?: StoredArtistRef[];
}

export interface IdSource {
    library?: Partial<Pick<CloudLibrary, 'tracks' | 'albums' | 'artists'>>;
    history?: readonly StoredHistoryEntry[];
    userPlaylists?: Record<string, StoredUserPlaylist>;
}

export interface IdRepair {
    records: <T extends Item>(kind: Kind, records: Record<string, T>) => Record<string, T>;
    item: <T extends Item>(kind: Kind, item: T) => T;
    playlist: <T extends StoredUserPlaylist>(playlist: T) => T;
}

const isLong = (id: string): boolean => /^\d{16,19}$/.test(id) && !Number.isSafeInteger(Number(id));
const isRounded = (id: string): boolean => isLong(id) && String(Number(id)) === id;

export const longIdRepair = (sources: readonly IdSource[]): IdRepair => {
    const exact = {
        track: new Map<number, string>(),
        album: new Map<number, string>(),
        artist: new Map<number, string>(),
    };

    const learn = (kind: Kind, value: Key | undefined): void => {
        const id = String(value ?? '');
        if (!isLong(id) || isRounded(id)) return;
        const known = exact[kind].get(Number(id));
        exact[kind].set(Number(id), known === undefined || known === id ? id : '');
    };
    const learnItem = (kind: Kind, item: Item | null | undefined): void => {
        if (!item) return;
        learn(kind, item.id);
        learn('artist', item.artist?.id);
        if (Array.isArray(item.artists)) item.artists.forEach((artist) => learn('artist', artist?.id));
        if (item.album) learnItem('album', item.album);
    };
    const learnRecords = (kind: Kind, records: Record<string, Item> = {}): void => {
        for (const [key, item] of Object.entries(records)) {
            learn(kind, key);
            learnItem(kind, item);
        }
    };
    for (const { library, history, userPlaylists } of sources) {
        learnRecords('track', library?.tracks);
        learnRecords('album', library?.albums);
        learnRecords('artist', library?.artists);
        history?.forEach((entry) => learnItem('track', entry));
        for (const playlist of Object.values(userPlaylists ?? {}))
            if (Array.isArray(playlist?.tracks)) playlist.tracks.forEach((track) => learnItem('track', track as Item));
    }

    const fix = (kind: Kind, value: Key): Key => {
        const id = String(value);
        return (isRounded(id) && exact[kind].get(Number(id))) || value;
    };
    const ref = <T extends Item>(kind: Kind, value: T): T => {
        if (value?.id === undefined || value.id === null) return value;
        const id = fix(kind, value.id);
        return id === value.id ? value : { ...value, id };
    };
    const item = <T extends Item>(kind: Kind, value: T): T => {
        if (!value) return value;
        let next = ref(kind, value);
        const set = <K extends keyof Item>(key: K, fixed: Item[K]): void => {
            if (fixed !== next[key]) next = { ...next, [key]: fixed };
        };
        if (value.artist) set('artist', ref('artist', value.artist));
        if (Array.isArray(value.artists)) {
            const artists = value.artists.map((artist) => ref('artist', artist));
            if (artists.some((artist, i) => artist !== value.artists?.[i])) set('artists', artists);
        }
        if (value.album) set('album', item('album', value.album));
        return next;
    };

    return {
        item,
        records: (kind, records) => {
            const result: typeof records = {};
            let changed = false;
            for (const [key, value] of Object.entries(records)) {
                const id = String(fix(kind, key));
                let next = item(kind, value);
                const own = String(next?.id ?? '');
                if (own !== id && isLong(own) && Number(own) === Number(id)) next = { ...next, id };
                changed ||= next !== value || id !== key;
                if (id === key || !records[id]) result[id] = next;
            }
            return changed ? result : records;
        },
        playlist: (playlist) => {
            if (!Array.isArray(playlist?.tracks)) return playlist;
            const tracks = playlist.tracks.map((track) => item('track', track as Item));
            return tracks.some((track, i) => track !== playlist.tracks?.[i])
                ? { ...playlist, tracks: tracks as typeof playlist.tracks }
                : playlist;
        },
    };
};
