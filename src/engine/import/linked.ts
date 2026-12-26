import { i18n } from '@/i18n';
import { ApiError } from '../api/errors';
import { API_ROOT, fetchWithRetry } from '../api/http';
import { addLinkedTracks, getPlaylist } from '../storage/playlists';
import type { Id, LinkService, PlaylistLink, Track } from '../types';
import { importTracks, type TrackQuery } from './csv-import';
import type { MissingTrack } from './missing';
import type { ImportSearch } from './search';
import type { ImportOptions, ProgressHandler } from './types';

interface LinkedTrack {
    id: string;
    title: string;
    artist: string;
    album: string;
    isrc: string;
    explicit: boolean | null;
}

export interface LinkedList {
    service: LinkService;
    url: string;
    title: string;
    partial: boolean;
    tracks: LinkedTrack[];
}

export interface LinkImport {
    tracks: Track[];
    missing: MissingTrack[];
    failed: number;
    link: PlaylistLink;
    title: string;
    partial: { count: number; service: string } | null;
}

export interface LinkCheck {
    added: number;
    missing: MissingTrack[];
    failed: number;
}

type LinkOptions = ImportOptions & {
    onProgress?: ProgressHandler;
    search?: ImportSearch;
    read?: (url: string, signal?: AbortSignal) => Promise<LinkedList>;
};

export const LINK_SERVICES: Record<LinkService, string> = {
    spotify: 'Spotify',
    apple: 'Apple Music',
    youtube: 'YouTube Music',
    deezer: 'Deezer',
    tidal: 'Tidal',
};

const REST_MS = 10 * 60_000;
const MAX_MARKS = 20_000;

const explain = (status: number): string => {
    if (status === 400) return i18n.t('engine.import.link.invalid');
    if (status === 404) return i18n.t('engine.import.link.notFound');
    if (status === 429) return i18n.t('engine.import.link.busy');
    return i18n.t('engine.import.link.failed');
};

export const readLink = async (link: string, signal?: AbortSignal): Promise<LinkedList> => {
    const url = `${API_ROOT}/v2/playlist?url=${encodeURIComponent(link.trim())}`;
    const response = await fetchWithRetry(url, { signal }, 0);
    if (!response.ok) throw new ApiError(explain(response.status), response.status, url);
    return (await response.json()) as LinkedList;
};

export const markOf = ({ id, title, artist }: Pick<LinkedTrack, 'id' | 'title' | 'artist'>): string => {
    let hash = 0x811c9dc5;
    for (const char of id || `${title}|${artist}`.toLowerCase())
        hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193);
    return (hash >>> 0).toString(36);
};

const marks = (value: string): string[] => value.split(' ').filter(Boolean);
const joinMarks = (values: Iterable<string>): string => [...new Set(values)].slice(-MAX_MARKS).join(' ');

const toQuery = ({ title, artist, album, isrc, explicit }: LinkedTrack): TrackQuery => ({
    title,
    artist,
    album,
    isrc,
    explicit,
});

const matchList = async (list: readonly LinkedTrack[], options: LinkOptions) => {
    const results = await importTracks(list.map(toQuery), { ...options, strictArtistMatch: true });
    const tracks: Track[] = [];
    const missing: MissingTrack[] = [];
    const missingMarks: string[] = [];
    const seen: string[] = [];
    const missed: string[] = [];
    let failed = 0;
    list.forEach((item, index) => {
        const result = results[index];
        if (result?.ok && result.value) {
            tracks.push(result.value);
            seen.push(markOf(item));
            return;
        }
        if (result?.ok) missed.push(markOf(item));
        else failed += 1;
        missing.push({ title: item.title, artist: item.artist, album: item.album });
        missingMarks.push(markOf(item));
    });
    return { tracks, missing, missingMarks, seen, missed, failed };
};

export const importLink = async (url: string, options: LinkOptions = {}): Promise<LinkImport> => {
    const list = await (options.read ?? readLink)(url, options.signal);
    if (!list.tracks.length) throw new Error(i18n.t('engine.import.link.empty'));
    const { tracks, missing, seen, missed, failed } = await matchList(list.tracks, options);
    return {
        tracks,
        missing,
        failed,
        link: { url: list.url, service: list.service, seen: joinMarks(seen), missed: joinMarks(missed) },
        title: list.title,
        partial: list.partial ? { count: list.tracks.length, service: LINK_SERVICES[list.service] } : null,
    };
};

const running = new Map<Id, Promise<LinkCheck>>();
const checkedAt = new Map<Id, number>();

const NOTHING: LinkCheck = { added: 0, missing: [], failed: 0 };

const runCheck = async (id: Id, retryMissed: boolean, options: LinkOptions): Promise<LinkCheck> => {
    const link = (await getPlaylist(id))?.link;
    if (!link) return NOTHING;
    const list = await (options.read ?? readLink)(link.url, options.signal);
    const known = new Set([...marks(link.seen), ...(retryMissed ? [] : marks(link.missed))]);
    const fresh = list.tracks.filter((track) => !known.has(markOf(track)));
    if (!fresh.length) return NOTHING;
    const { tracks, missing: all, missingMarks, seen, missed, failed } = await matchList(fresh, options);
    const before = new Set(marks(link.missed));
    const missing = all.filter((_, index) => !before.has(missingMarks[index] ?? ''));
    if (!seen.length && missed.every((mark) => before.has(mark))) return { added: 0, missing, failed };
    const found = new Set(seen);
    const added = await addLinkedTracks(id, tracks, {
        ...link,
        seen: joinMarks([...marks(link.seen), ...seen]),
        missed: joinMarks([...marks(link.missed), ...missed].filter((mark) => !found.has(mark))),
    });
    return { added, missing, failed };
};

const launch = (id: Id, retryMissed: boolean, options: LinkOptions): Promise<LinkCheck> => {
    const check = runCheck(id, retryMissed, options).finally(() => {
        if (running.get(id) === check) running.delete(id);
    });
    running.set(id, check);
    checkedAt.set(id, Date.now());
    return check;
};

export const checkLink = async (id: Id, options: LinkOptions = {}): Promise<LinkCheck> => {
    await running.get(id)?.catch(() => undefined);
    return launch(id, true, options);
};

export const autoCheckLink = async (id: Id, options: LinkOptions = {}): Promise<LinkCheck> => {
    const rested = Date.now() - (checkedAt.get(id) ?? -REST_MS) >= REST_MS;
    return rested && !running.has(id) ? launch(id, false, options) : NOTHING;
};
