import type { Album } from '../types';
import { filterAlbums } from '../storage/content-blocking';
import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { normalizeName, wordOverlap } from '@/lib/text';
import { LruCache } from './cache';
import { getJson, type RequestOptions } from './http';
import { imageUrl } from './images';
import { searchAlbums } from './search';

interface RawPick {
    type?: string;
    id?: number | string;
    title?: string;
    artist?: { id?: number | string; name?: string };
    releaseDate?: string;
    cover?: string;
    explicit?: boolean;
}

interface EditorsPicksSource {
    file: string;
    label: string;
    date: string;
}

const resolved = new LruCache<string, Album | null>(100);

export const clearEditorsPicksCache = (): void => resolved.clear();

const toAlbum = (pick: RawPick): Album | null => {
    if (pick.type !== 'album' || pick.id == null || !pick.title || !pick.artist?.name) return null;
    const artist = { id: String(pick.artist.id ?? ''), name: pick.artist.name };
    return {
        kind: 'album',
        id: String(pick.id),
        title: pick.title,
        artist,
        artists: [artist],
        cover: pick.cover ? imageUrl(pick.cover, 640) : null,
        explicit: !!pick.explicit,
        releaseDate: pick.releaseDate ?? null,
        numberOfTracks: 0,
        type: 'ALBUM',
        upc: null,
        label: null,
        copyright: null,
        copyrights: [],
        description: null,
    };
};

const shuffle = <T>(items: T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j] as T, out[i] as T];
    }
    return out;
};

export const getEditorsPicksSources = async (options: RequestOptions = {}): Promise<EditorsPicksSource[]> => {
    const list = await getJson<EditorsPicksSource[]>('/editors-picks-old/index.json', options);
    const seen = new Set<string>();
    return list.filter((entry) => !seen.has(entry.file) && !!seen.add(entry.file));
};

export const getEditorsPicks = async (options: RequestOptions = {}): Promise<Album[]> => {
    const source = getSetting(SETTINGS.homeEditorsPicksSource);
    const path = source === 'current' ? '/editors-picks.json' : `/editors-picks-old/${encodeURIComponent(source)}`;
    const raw = await getJson<RawPick[]>(path, options);
    const albums = filterAlbums((Array.isArray(raw) ? raw : []).flatMap((pick) => toAlbum(pick) ?? []));
    return getSetting(SETTINGS.homeShuffleEditorsPicks) ? shuffle(albums) : albums;
};

const matchScore = (album: Album, pick: Album) =>
    wordOverlap(pick.title, album.title) * 2 + wordOverlap(pick.artist.name, album.artist.name);

export const resolveEditorsPick = async (pick: Album, options: RequestOptions = {}): Promise<Album | null> => {
    const key = `${normalizeName(pick.artist.name)}|${normalizeName(pick.title)}`;
    if (resolved.has(key)) return resolved.get(key) ?? null;
    const candidates = await searchAlbums(`${pick.artist.name} ${pick.title}`, { limit: 8, ...options });
    let best: Album | null = null;
    let score = 1.5;
    for (const candidate of candidates) {
        const s = matchScore(candidate, pick);
        if (s >= score) {
            score = s;
            best = candidate;
        }
    }
    resolved.set(key, best);
    return best;
};
