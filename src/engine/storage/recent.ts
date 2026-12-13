import type { Album, Artist, Mix, Playlist, RecentActivity } from '../types';
import { readJson, writeJson } from './local';
import type { Stored, StoredUserPlaylist } from './stored';
import { decodeItem } from './wire';
import { decodeUserPlaylist } from './wire-playlists';

const KEY = 'monochrome-recent-activity';
const LIMIT = 10;

type RecentKind = keyof RecentActivity;

type RawRecents = { [K in RecentKind]?: unknown[] };

const hasKind = (item: unknown): item is { kind: string } =>
    typeof item === 'object' && item !== null && 'kind' in item;

const decoders: { [K in RecentKind]: (raw: unknown) => RecentActivity[K][number] } = {
    artists: (raw) => (hasKind(raw) ? (raw as Artist) : decodeItem('artist', raw as Stored<'artist'>)),
    albums: (raw) => (hasKind(raw) ? (raw as Album) : decodeItem('album', raw as Stored<'album'>)),
    mixes: (raw) => (hasKind(raw) ? (raw as Mix) : decodeItem('mix', raw as Stored<'mix'>)),
    playlists: (raw) => {
        if (hasKind(raw)) return raw as Playlist;
        const row = raw as { uuid?: unknown; name?: unknown };
        if (row.uuid === undefined && typeof row.name === 'string')
            return decodeUserPlaylist(raw as StoredUserPlaylist);
        return decodeItem('playlist', raw as Stored<'playlist'>);
    },
};

const KINDS: readonly RecentKind[] = ['artists', 'albums', 'playlists', 'mixes'];

const read = (): RawRecents => readJson<RawRecents>(KEY, {});

export const getRecents = (): RecentActivity => {
    const raw = read();
    const list = <K extends RecentKind>(kind: K): RecentActivity[K] =>
        (Array.isArray(raw[kind]) ? raw[kind] : [])
            .filter((item) => item && typeof item === 'object')
            .map(decoders[kind]) as RecentActivity[K];
    return { artists: list('artists'), albums: list('albums'), playlists: list('playlists'), mixes: list('mixes') };
};

export const addRecent = <K extends RecentKind>(kind: K, item: RecentActivity[K][number]): void => {
    const raw = read();
    const existing = (Array.isArray(raw[kind]) ? raw[kind] : []) as { id?: unknown }[];
    const next = [item, ...existing.filter((entry) => String(entry?.id) !== item.id)].slice(0, LIMIT);
    writeJson(KEY, { ...Object.fromEntries(KINDS.map((k) => [k, raw[k] ?? []])), [kind]: next });
};

export const clearRecents = (): void => {
    writeJson(KEY, { artists: [], albums: [], playlists: [], mixes: [] });
};
