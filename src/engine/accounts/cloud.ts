import { parseJson } from '@/lib/json';
import type { StoredHistoryEntry } from '../storage/history';
import type { Stored, StoredUserPlaylist } from '../storage/stored';
import type { UserFolder } from '../types';
import { readSync, writeSync } from './pocketbase';

export interface CloudLibrary {
    tracks: Record<string, Stored<'track'>>;
    albums: Record<string, Stored<'album'>>;
    artists: Record<string, Stored<'artist'>>;
    playlists: Record<string, Stored<'playlist'>>;
    mixes: Record<string, Stored<'mix'>>;
}

export interface RawProfile {
    username?: string | null;
    display_name?: string | null;
    avatar_url?: string | null;
    banner?: string | null;
    banner_url?: string | null;
    status?: string | null;
    about?: string | null;
    website?: string | null;
    privacy?: unknown;
    privacy_playlists?: string | null;
    privacy_lastfm?: string | null;
    lastfm_username?: string | null;
    librefm_username?: string | null;
    sonosphere_username?: string | null;
    favorite_albums?: unknown;
    user_playlists?: unknown;
}

export interface CloudRecord {
    appUserId: string | null;
    profile: RawProfile;
    library: CloudLibrary;
    history: StoredHistoryEntry[];
    userPlaylists: Record<string, StoredUserPlaylist>;
    userFolders: Record<string, UserFolder>;
}

export interface RawSync {
    appUserId?: string | number | null;
    profile?: RawProfile | null;
    library?: unknown;
    history?: unknown;
    userPlaylists?: unknown;
    userFolders?: unknown;
}

export type CloudPatch = Partial<Pick<CloudRecord, 'library' | 'history' | 'userPlaylists' | 'userFolders'>>;

export const parseField = <T>(value: unknown, fallback: T): T => {
    if (value === null || value === undefined || value === '') return fallback;
    if (typeof value !== 'string') return value as T;
    try {
        return parseJson(value) as T;
    } catch {
        return fallback;
    }
};

const isObjectMap = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const timestampOf = (record: Record<string, unknown>): number => {
    const value = record.updatedAt ?? record.updated ?? record.createdAt ?? record.created;
    const numeric = Number(value || 0);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
    const date = Date.parse(String(value ?? ''));
    return Number.isFinite(date) ? date : 0;
};

export const dedupeRecords = <T extends { id: string | number }>(records: unknown): Record<string, T> => {
    const byIdentity = new Map<string, Record<string, unknown>>();
    for (const [key, value] of Object.entries(isObjectMap(records) ? records : {})) {
        if (!isObjectMap(value)) continue;
        const record: Record<string, unknown> = { ...value, id: value.id || key };
        const identity = record.canonicalId ? `canonical:${String(record.canonicalId)}` : `id:${String(record.id)}`;
        const existing = byIdentity.get(identity);
        if (!existing || timestampOf(record) >= timestampOf(existing)) byIdentity.set(identity, record);
    }
    const result: Record<string, T> = {};
    for (const record of byIdentity.values()) result[String(record.id)] = record as T;
    return result;
};

const library = (value: unknown): CloudLibrary => {
    const raw = parseField<Partial<CloudLibrary>>(value, {});
    return {
        tracks: isObjectMap(raw.tracks) ? raw.tracks : {},
        albums: isObjectMap(raw.albums) ? raw.albums : {},
        artists: isObjectMap(raw.artists) ? raw.artists : {},
        playlists: isObjectMap(raw.playlists) ? raw.playlists : {},
        mixes: isObjectMap(raw.mixes) ? raw.mixes : {},
    };
};

const toRecord = (raw: RawSync): CloudRecord => ({
    appUserId: raw.appUserId === null || raw.appUserId === undefined ? null : String(raw.appUserId),
    profile: raw.profile ?? {},
    library: library(raw.library),
    history: parseField<StoredHistoryEntry[]>(raw.history, []).filter((entry) => entry?.timestamp),
    userPlaylists: dedupeRecords<StoredUserPlaylist>(parseField(raw.userPlaylists, {})),
    userFolders: dedupeRecords<UserFolder>(parseField(raw.userFolders, {})),
});

let cached: CloudRecord | null = null;
let pending: Promise<CloudRecord> | null = null;
let session = new AbortController();

export const cloudSessionSignal = (): AbortSignal => session.signal;

export const fetchCloudRecord = ({ fresh = false } = {}): Promise<CloudRecord> => {
    if (cached && !fresh) return Promise.resolve(cached);
    const { signal } = session;
    pending ??= readSync(signal)
        .then((raw) => {
            signal.throwIfAborted();
            return (cached = toRecord(raw ?? {}));
        })
        .finally(() => {
            if (!signal.aborted) pending = null;
        });
    return pending;
};

export const patchCloudRecord = async (patch: CloudPatch): Promise<CloudRecord> => {
    const { signal } = session;
    const base = await fetchCloudRecord();
    signal.throwIfAborted();
    const body: CloudPatch = { ...patch };
    if (patch.userPlaylists) body.userPlaylists = dedupeRecords(patch.userPlaylists);
    if (patch.userFolders) body.userFolders = dedupeRecords(patch.userFolders);
    const updated = await writeSync(body, signal);
    signal.throwIfAborted();
    const next = toRecord({ ...base, ...body, ...updated });
    cached = { ...next, appUserId: next.appUserId ?? base.appUserId, profile: base.profile };
    return cached;
};

export const updateCachedProfile = (profile: RawProfile): void => {
    if (cached) cached = { ...cached, profile: { ...cached.profile, ...profile } };
};

export const forgetCloudRecord = (): void => {
    session.abort();
    session = new AbortController();
    cached = null;
    pending = null;
};
