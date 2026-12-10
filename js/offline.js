import { getExtensionFromBlob } from './utils.js';

const T = typeof window !== 'undefined' ? window.__TAURI_INTERNALS__ : null;

export const offlineSupported = !!(T && typeof T.convertFileSrc === 'function');

const invoke = (cmd, args, options) => T.invoke(cmd, args, options);
const CONCURRENCY = 2;
const entries = new Map();
const collections = new Map();
const pending = new Map();
const queue = [];
let active = 0;
let dir = null;
let ready = null;
let writing = Promise.resolve();
const coverFiles = new Map();

const keyOf = (t) => String(t && typeof t === 'object' ? t.id : t);

function emit() {
    window.dispatchEvent(new CustomEvent('offline-changed'));
}

function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
}

function fileBase(key) {
    return `${key.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)}-${hash(key)}`;
}

function pathOf(file) {
    const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
    return dir.endsWith(sep) ? dir + file : dir + sep + file;
}

function slim(track) {
    try {
        return JSON.parse(JSON.stringify(track));
    } catch {
        return {
            id: track.id,
            title: track.title,
            duration: track.duration,
            artist: track.artist,
            artists: track.artists,
            album: track.album,
        };
    }
}

function persist() {
    const tracks = [...entries.values()];
    writing = writing
        .then(() =>
            invoke('offline_index_write', {
                index: { version: 1, tracks, collections: Object.fromEntries(collections) },
            })
        )
        .catch((e) => console.warn('[offline] index write failed', e));
    return writing;
}

const coverFileOf = (cover) => `cover-${hash(String(cover))}.img`;

function indexCovers() {
    coverFiles.clear();
    for (const e of entries.values()) if (e.cover && e.coverFile) coverFiles.set(e.cover, e.coverFile);
}

export function offlineCoverUrl(cover) {
    if (!offlineSupported || !dir || !cover) return null;
    const file = coverFiles.get(cover);
    return file ? T.convertFileSrc(pathOf(file), 'asset') : null;
}

async function saveCover(track, api) {
    const cover = track?.album?.cover;
    if (!cover || typeof cover !== 'string') return {};
    const coverFile = coverFileOf(cover);
    if (coverFiles.get(cover) === coverFile) return { cover, coverFile };
    try {
        const url = api.getRemoteCoverUrl?.(cover, '640') || cover;
        if (!/^https?:/i.test(url)) return {};
        const res = await fetch(url);
        if (!res.ok) return {};
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!bytes.length) return {};
        await invoke('offline_save', bytes, { headers: { 'x-name': coverFile } });
        coverFiles.set(cover, coverFile);
        return { cover, coverFile };
    } catch {
        return {};
    }
}

async function pruneCovers() {
    const used = new Set([...entries.values()].map((e) => e.coverFile).filter(Boolean));
    const stale = [...new Set(coverFiles.values())].filter((f) => !used.has(f));
    indexCovers();
    if (stale.length) await invoke('offline_delete', { names: stale }).catch(() => {});
}

export function initOffline() {
    if (!offlineSupported) return Promise.resolve();
    ready ??= (async () => {
        dir = await invoke('offline_dir');
        const [index, files] = await Promise.all([invoke('offline_index_read'), invoke('offline_files')]);
        const sizes = new Map(files.map(([name, size]) => [name, size]));
        let dirty = false;
        for (const e of Array.isArray(index?.tracks) ? index.tracks : []) {
            if (e?.key && e.track && sizes.has(e.file)) entries.set(e.key, { ...e, size: sizes.get(e.file) });
            else dirty = true;
        }
        for (const [k, keys] of Object.entries(index?.collections || {})) {
            if (Array.isArray(keys)) collections.set(k, keys.map(String));
        }
        for (const e of entries.values()) if (e.coverFile && !sizes.has(e.coverFile)) delete e.coverFile;
        indexCovers();
        const known = new Set([...entries.values()].flatMap((e) => [e.file, e.coverFile].filter(Boolean)));
        const orphans = [...sizes.keys()].filter((n) => !known.has(n));
        if (orphans.length) await invoke('offline_delete', { names: orphans }).catch(() => {});
        if (dirty) await persist();
        emit();
    })().catch((e) => console.warn('[offline] init failed', e));
    return ready;
}

export const isOffline = (track) => entries.has(keyOf(track));
export const isOfflinePending = (track) => pending.has(keyOf(track));
export const offlineCount = () => entries.size;
export const collectionKey = (type, item) => `${type}:${item?.uuid || item?.id}`;

export function isCollectionOffline(key) {
    const keys = collections.get(key);
    return !!keys?.length && keys.every((k) => entries.has(k));
}

export function offlineTracks() {
    return [...entries.values()].sort((a, b) => b.addedAt - a.addedAt).map((e) => e.track);
}

export function offlineUsage() {
    let bytes = 0;
    for (const e of entries.values()) bytes += e.size || 0;
    return bytes;
}

export function offlineStreamInfo(id) {
    const e = id == null ? null : entries.get(String(id));
    if (!e || !dir) return null;
    return {
        url: T.convertFileSrc(pathOf(e.file), 'asset'),
        provider: 'offline',
        source: 'offline',
        quality: e.quality,
        codec: e.ext === 'flac' ? 'flac' : e.ext,
        lossless: e.ext === 'flac' || e.ext === 'wav',
        rgInfo: e.rgInfo || null,
    };
}

export function canSaveOffline(track) {
    return (
        !!track &&
        track.type !== 'video' &&
        !track.isLocal &&
        !track.isTracker &&
        !track.isPodcast &&
        !track.isUnavailable
    );
}

async function download(track, api, quality) {
    const ui = await import('./downloads.js').catch(() => null);
    const taskId = `offline:${keyOf(track)}`;
    const abort = new AbortController();
    ui?.addDownloadTask(taskId, track, null, api, abort);
    try {
        await store(track, api, quality, (p) => ui?.updateDownloadProgress(taskId, p), abort.signal);
        ui?.completeDownloadTask(taskId, true);
        setTimeout(() => ui?.removeDownloadTask?.(taskId), 2500);
    } catch (e) {
        if (e?.name === 'AbortError') throw e;
        ui?.completeDownloadTask(taskId, false, 'Offline download failed');
        throw e;
    }
}

async function store(track, api, quality, onProgress, signal) {
    const key = keyOf(track);
    const blob = await api.downloadTrack(track.id, quality, undefined, {
        track,
        triggerDownload: false,
        onProgress,
        signal,
    });
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!(blob instanceof Blob) || !blob.size) throw new Error('Download returned no audio');
    const ext = ((await getExtensionFromBlob(blob)) || 'flac').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'flac';
    const file = `${fileBase(key)}.${ext}`;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const size = await invoke('offline_save', bytes, { headers: { 'x-name': file } });
    onProgress?.({ stage: 'processing', message: 'Saving cover...' });
    const art = await saveCover(track, api);
    const old = entries.get(key);
    entries.set(key, { key, file, size, ext, quality, addedAt: Date.now(), track: slim(track), ...art });
    if (old && old.file !== file) await invoke('offline_delete', { names: [old.file] }).catch(() => {});
    await persist();
}

function pump() {
    while (active < CONCURRENCY && queue.length) {
        const job = queue.shift();
        active++;
        void download(job.track, job.api, job.quality)
            .then(job.resolve, job.reject)
            .finally(() => {
                active--;
                pending.delete(keyOf(job.track));
                emit();
                pump();
            });
    }
}

export async function saveOffline(tracks, { api, quality, collection }) {
    if (!offlineSupported) return { saved: 0, failed: 0, skipped: tracks.length };
    await initOffline();
    const todo = [];
    const seen = new Set();
    for (const t of tracks) {
        const key = keyOf(t);
        if (!canSaveOffline(t) || seen.has(key) || entries.has(key)) continue;
        seen.add(key);
        if (pending.has(key)) {
            todo.push(pending.get(key));
            continue;
        }
        const p = new Promise((resolve, reject) => queue.push({ track: t, api, quality, resolve, reject }));
        pending.set(key, p);
        todo.push(p);
    }
    emit();
    pump();
    const results = await Promise.allSettled(todo);
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length)
        console.warn(
            '[offline] downloads failed',
            failed.map((r) => r.reason)
        );
    if (collection) {
        const keys = [...new Set(tracks.filter(canSaveOffline).map(keyOf))].filter((k) => entries.has(k));
        if (keys.length) collections.set(collection, keys);
        await persist();
        emit();
    }
    return { saved: results.length - failed.length, failed: failed.length, skipped: tracks.length - todo.length };
}

export async function removeOfflineCollection(key) {
    const keys = collections.get(key) || [];
    collections.delete(key);
    const n = await removeOffline(keys.map((id) => ({ id })));
    if (!n) await persist();
    return n;
}

export async function removeOffline(tracks) {
    if (!offlineSupported) return 0;
    await initOffline();
    const names = [];
    for (const t of tracks) {
        const e = entries.get(keyOf(t));
        if (!e) continue;
        entries.delete(e.key);
        names.push(e.file);
    }
    for (const [k, keys] of collections) if (!keys.some((key) => entries.has(key))) collections.delete(k);
    if (!names.length) return 0;
    emit();
    await persist();
    await invoke('offline_delete', { names }).catch((e) => console.warn('[offline] delete failed', e));
    await pruneCovers();
    return names.length;
}

export async function clearOffline() {
    if (!offlineSupported) return;
    await initOffline();
    entries.clear();
    collections.clear();
    coverFiles.clear();
    for (const job of queue.splice(0)) {
        pending.delete(keyOf(job.track));
        job.reject(new Error('Offline downloads cleared'));
    }
    await writing;
    await invoke('offline_clear');
    emit();
}

export function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}
