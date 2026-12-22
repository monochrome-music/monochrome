import { i18n } from '@/i18n';
import { ApiError } from '../api/errors';
import { getSession } from './auth';
import { dataApi } from './client';
import { dataBaseUrl, hasCustomDatabase } from './config';
import type { CloudPatch, RawSync } from './cloud';

const PROBE_TIMEOUT_MS = 10_000;

interface PocketBaseUser {
    id: string;
    firebase_id?: string;
    library?: unknown;
    history?: unknown;
    user_playlists?: unknown;
    user_folders?: unknown;
    [key: string]: unknown;
}

const probes = new Map<string, { signal?: AbortSignal; pending: Promise<boolean> }>();
const recordIds = new Map<string, string>();

const probe = async (base: string, signal?: AbortSignal): Promise<boolean> => {
    const timeout = AbortSignal.timeout(PROBE_TIMEOUT_MS);
    const response = await fetch(`${base}/api/health`, {
        credentials: 'omit',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return false;
    const health = (await response.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
    return health?.code === 200 && /healthy/i.test(String(health.message ?? ''));
};

const isPocketBase = (base: string, signal?: AbortSignal): Promise<boolean> => {
    if (!hasCustomDatabase()) return Promise.resolve(false);
    const cached = probes.get(base);
    if (cached && cached.signal === signal) return cached.pending;
    const pending = probe(base, signal).catch(() => {
        if (probes.get(base)?.pending === pending) probes.delete(base);
        signal?.throwIfAborted();
        throw new Error(i18n.t('engine.account.errors.databaseUnreachable', { url: base }));
    });
    probes.set(base, { signal, pending });
    return pending;
};

const request = async <T>(base: string, path: string, uid: string, init: RequestInit = {}, query = {}): Promise<T> => {
    init.signal?.throwIfAborted();
    const url = `${base}/api/collections/DB_users/records${path}?${new URLSearchParams({ ...query, f_id: uid })}`;
    const response = await fetch(url, {
        credentials: 'omit',
        ...init,
        ...(init.body ? { headers: { 'Content-Type': 'application/json' } } : {}),
    });
    if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { message?: unknown } | null;
        const reason = typeof data?.message === 'string' && data.message ? data.message : `HTTP ${response.status}`;
        throw new ApiError(i18n.t('engine.account.errors.database', { reason }), response.status, url);
    }
    return (await response.json()) as T;
};

const currentUserId = async (signal?: AbortSignal): Promise<string> => {
    const session = await getSession(signal);
    signal?.throwIfAborted();
    if (!session) throw new Error(i18n.t('engine.account.errors.signedOut'));
    return session.user.id;
};

const findUser = async (base: string, uid: string, signal?: AbortSignal): Promise<PocketBaseUser | null> => {
    const query = { page: '1', perPage: '1', filter: `firebase_id=${JSON.stringify(uid)}` };
    const list = await request<{ items?: PocketBaseUser[] }>(base, '', uid, { signal }, query);
    return list.items?.[0] ?? null;
};

const createUser = async (base: string, uid: string, signal?: AbortSignal): Promise<PocketBaseUser> => {
    const body = JSON.stringify({ firebase_id: uid, library: {}, history: [], user_playlists: {}, user_folders: {} });
    try {
        return await request<PocketBaseUser>(base, '', uid, { method: 'POST', body, signal });
    } catch (error) {
        signal?.throwIfAborted();
        const existing = await findUser(base, uid, signal).catch(() => null);
        if (existing) return existing;
        throw error;
    }
};

const toSync = (user: PocketBaseUser): RawSync => ({
    appUserId: user.firebase_id,
    profile: user,
    library: user.library,
    history: user.history,
    userPlaylists: user.user_playlists,
    userFolders: user.user_folders,
});

const loadUser = async (base: string, uid: string, signal?: AbortSignal): Promise<PocketBaseUser> => {
    const user = (await findUser(base, uid, signal)) ?? (await createUser(base, uid, signal));
    signal?.throwIfAborted();
    recordIds.set(`${base} ${uid}`, user.id);
    return user;
};

const saveUser = async (base: string, patch: CloudPatch, signal?: AbortSignal): Promise<RawSync> => {
    const uid = await currentUserId(signal);
    const id = recordIds.get(`${base} ${uid}`) ?? (await loadUser(base, uid, signal)).id;
    const fields = {
        library: patch.library,
        history: patch.history,
        user_playlists: patch.userPlaylists,
        user_folders: patch.userFolders,
    };
    const body = Object.fromEntries(
        Object.entries(fields).flatMap(([key, value]) => (value === undefined ? [] : [[key, JSON.stringify(value)]]))
    );
    const path = `/${encodeURIComponent(id)}`;
    return toSync(
        await request<PocketBaseUser>(base, path, uid, { method: 'PATCH', body: JSON.stringify(body), signal })
    );
};

export const readSync = async (signal?: AbortSignal): Promise<RawSync | null> => {
    const base = dataBaseUrl();
    const pocketBase = await isPocketBase(base, signal);
    signal?.throwIfAborted();
    if (pocketBase) return toSync(await loadUser(base, await currentUserId(signal), signal));
    return dataApi<RawSync>('/api/sync', { signal });
};

export const writeSync = async (patch: CloudPatch, signal?: AbortSignal): Promise<RawSync | null> => {
    const base = dataBaseUrl();
    const pocketBase = await isPocketBase(base, signal);
    signal?.throwIfAborted();
    if (pocketBase) return saveUser(base, patch, signal);
    return dataApi<RawSync | null>('/api/sync', { method: 'PATCH', body: JSON.stringify(patch), signal });
};
