import { imageUrl } from '@/engine/api/images';
import { parseStreamHead, probeStream } from '@/engine/api/probe';
import type { SourceKey } from '@/engine/api/source-choice';
import { trackCoverTarget } from '@/engine/covers';
import { SpeedMeter } from '@/engine/downloads/meter';
import { downloadManager, trackReport } from '@/engine/downloads/service';
import { streamQuality, type DownloadQuality } from '@/engine/downloads/formats';
import { downloadTrackBlob, type TrackDownloadOptions } from '@/engine/downloads/track';
import type { Quality, StreamProbe, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import { keepOfflineCovers, offlineCoverUrl, setOfflineCover } from './covers';
import {
    clearFiles,
    deleteFiles,
    fileUrl,
    listFiles,
    offlineSupported,
    readFile,
    readIndex,
    writeFile,
    writeIndex,
} from './files';
import {
    canSaveOffline,
    coverFileOf,
    fileBase,
    newestFirst,
    restoreIndex,
    totalSize,
    type OfflineEntry,
} from './model';

export interface OfflineSnapshot {
    saved: ReadonlySet<string>;
    pending: ReadonlySet<string>;
    collections: ReadonlyMap<string, readonly string[]>;
    tracks: readonly Track[];
    probes: ReadonlyMap<string, StreamProbe>;
    usage: number;
}

interface SaveResult {
    saved: number;
    failed: number;
}

const entries = new Map<string, OfflineEntry>();
const collections = new Map<string, string[]>();
const pending = new Map<string, Promise<void>>();
const audioUrls = new Map<string, string>();
const listeners = new Set<() => void>();
let ready: Promise<void> | null = null;
let writing: Promise<unknown> = Promise.resolve();

const labelled = (probe: StreamProbe): StreamProbe => ({ ...probe, source: i18n.t('engine.offline.device') });

const emit = () => listeners.forEach((listener) => listener());

export const subscribeOffline = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const offlineSnapshot = (): OfflineSnapshot => ({
    saved: new Set(entries.keys()),
    pending: new Set(pending.keys()),
    collections: new Map(collections),
    tracks: newestFirst(entries.values()),
    probes: new Map(
        [...entries.values()].flatMap((entry) => (entry.probe ? [[entry.key, labelled(entry.probe)] as const] : []))
    ),
    usage: totalSize(entries.values()),
});

const persist = () => {
    const index = { version: 1 as const, tracks: [...entries.values()], collections: Object.fromEntries(collections) };
    writing = writing
        .then(() => writeIndex(index))
        .catch((error) => console.warn('[offline] index write failed', error));
    return writing;
};

const loadCover = async (entry: OfflineEntry) => {
    if (entry.cover && entry.coverFile) setOfflineCover(entry.cover, await readFile(entry.coverFile));
};

const PROBE_BYTES = 42;

const usableProbe = (probe: StreamProbe | null, quality: Quality): StreamProbe | undefined =>
    probe && (probe.lossless || quality !== 'LOSSLESS') ? probe : undefined;

const blobProbe = async (blob: Blob, quality: Quality): Promise<StreamProbe | undefined> =>
    usableProbe(parseStreamHead(new Uint8Array(await blob.slice(0, PROBE_BYTES).arrayBuffer())), quality);

const fileProbe = async (entry: OfflineEntry): Promise<StreamProbe | undefined> => {
    const url = await fileUrl(entry.file);
    if (url) return usableProbe(await probeStream(url, `offline:${entry.file}`), entry.quality);
    return blobProbe(await readFile(entry.file), entry.quality);
};

const backfillProbes = async () => {
    let changed = false;
    for (const entry of [...entries.values()]) {
        if (entry.probe) continue;
        try {
            const probe = await fileProbe(entry);
            if (!probe || entries.get(entry.key) !== entry) continue;
            entries.set(entry.key, { ...entry, probe });
            changed = true;
        } catch {
            continue;
        }
    }
    if (!changed) return;
    await persist();
    emit();
};

const load = async () => {
    const [index, sizes] = await Promise.all([readIndex(), listFiles()]);
    const restored = restoreIndex(index, sizes);
    for (const entry of restored.entries) entries.set(entry.key, entry);
    for (const [key, keys] of restored.collections) collections.set(key, keys);
    await Promise.all(restored.entries.map(loadCover));
    if (restored.orphans.length) await deleteFiles(restored.orphans);
    if (restored.dirty) await persist();
    emit();
    void backfillProbes();
};

export const initOffline = (): Promise<void> => {
    if (!offlineSupported) return Promise.resolve();
    ready ??= load().catch((error) => console.warn('[offline] init failed', error));
    return ready;
};

export const offlineStream = async (
    id: string
): Promise<{ url: string; quality: Quality; probe: StreamProbe | null; source: SourceKey | null } | null> => {
    await initOffline();
    const entry = entries.get(id);
    if (!entry) return null;
    let url = audioUrls.get(entry.file);
    if (!url) {
        url = (await fileUrl(entry.file)) ?? URL.createObjectURL(await readFile(entry.file));
        audioUrls.set(entry.file, url);
    }
    return {
        url,
        quality: entry.quality,
        probe: entry.probe ? labelled(entry.probe) : null,
        source: entry.source ?? null,
    };
};

const saveCover = async (cover: string | null | undefined): Promise<Pick<OfflineEntry, 'cover' | 'coverFile'>> => {
    if (!cover) return {};
    const coverFile = coverFileOf(cover);
    if (offlineCoverUrl(cover)) return { cover, coverFile };
    const url = imageUrl(cover, 640);
    if (!/^https?:/i.test(url)) return {};
    try {
        const response = await fetch(url);
        if (!response.ok) return {};
        const blob = await response.blob();
        await writeFile(coverFile, blob);
        setOfflineCover(cover, blob);
        return { cover, coverFile };
    } catch {
        return {};
    }
};

const dropFiles = async (files: readonly string[]) => {
    for (const file of files) {
        const url = audioUrls.get(file);
        if (url) URL.revokeObjectURL(url);
        audioUrls.delete(file);
    }
    await deleteFiles(files);
};

const store = async (track: Track, quality: DownloadQuality, options: TrackDownloadOptions) => {
    const { blob, extension, source } = await downloadTrackBlob(track, quality, options);
    const file = `${fileBase(track.id)}.${extension}`;
    const size = await writeFile(file, blob);
    const art = await saveCover(track.album?.cover);
    const old = entries.get(track.id);
    const kept = streamQuality(quality);
    const probe = await blobProbe(blob, kept).catch(() => undefined);
    entries.set(track.id, {
        key: track.id,
        file,
        size,
        quality: kept,
        addedAt: Date.now(),
        track,
        ...art,
        ...(source ? { source } : {}),
        ...(probe ? { probe } : {}),
    });
    if (old && old.file !== file) await dropFiles([old.file]);
    await persist();
    emit();
};

const awaitJob = (id: string) =>
    new Promise<void>((resolve, reject) => {
        const off = downloadManager.subscribe((jobs) => {
            const job = jobs.find((candidate) => candidate.id === id);
            if (job?.status === 'queued' || job?.status === 'running') return;
            off();
            if (job?.status !== 'completed') return reject(new Error(job?.error ?? i18n.t('engine.offline.failed')));
            resolve();
            setTimeout(() => downloadManager.remove(id), 2500);
        });
    });

const download = (track: Track, quality: DownloadQuality): Promise<void> => {
    const id = downloadManager.enqueue({
        key: `offline:${track.id}`,
        kind: 'offline',
        title: getTrackTitle(track),
        subtitle: getTrackArtists(track),
        cover: track.album?.cover ?? null,
        coverKey: trackCoverTarget(track).key,
        total: 1,
        run: ({ signal, report }) => {
            const speed = new SpeedMeter();
            return store(track, quality, { signal, onProgress: (progress) => report(trackReport(progress, speed)) });
        },
    });
    return id ? awaitJob(id) : Promise.resolve();
};

const enqueue = (track: Track, quality: DownloadQuality): Promise<void> => {
    const existing = pending.get(track.id);
    if (existing) return existing;
    const job = download(track, quality).finally(() => {
        pending.delete(track.id);
        emit();
    });
    pending.set(track.id, job);
    return job;
};

export const saveOffline = async (
    tracks: readonly Track[],
    { quality, collection }: { quality: DownloadQuality; collection?: string }
): Promise<SaveResult> => {
    await initOffline();
    const eligible = tracks.filter(canSaveOffline);
    const jobs = new Map<string, Promise<void>>();
    for (const item of eligible) {
        if (!jobs.has(item.id) && !entries.has(item.id)) jobs.set(item.id, enqueue(item, quality));
    }
    emit();
    const results = await Promise.allSettled(jobs.values());
    const failed = results.filter((result) => result.status === 'rejected').length;
    if (collection) {
        const keys = [...new Set(eligible.map((item) => item.id))].filter((key) => entries.has(key));
        if (keys.length) collections.set(collection, keys);
        await persist();
        emit();
    }
    return { saved: results.length - failed, failed };
};

export const removeOffline = async (ids: readonly string[]): Promise<number> => {
    await initOffline();
    const removed = ids.flatMap((id) => {
        const entry = entries.get(id);
        entries.delete(id);
        return entry ? [entry] : [];
    });
    for (const [key, keys] of collections) if (!keys.some((id) => entries.has(id))) collections.delete(key);
    if (!removed.length) return 0;
    emit();
    await persist();
    const usedCovers = new Set([...entries.values()].flatMap((entry) => (entry.coverFile ? [entry.coverFile] : [])));
    const staleCovers = removed.flatMap((entry) =>
        entry.coverFile && !usedCovers.has(entry.coverFile) ? [entry.coverFile] : []
    );
    keepOfflineCovers(new Set([...entries.values()].flatMap((entry) => (entry.cover ? [entry.cover] : []))));
    await dropFiles([...removed.map((entry) => entry.file), ...new Set(staleCovers)]);
    return removed.length;
};

export const removeOfflineCollection = async (key: string): Promise<number> => {
    const keys = collections.get(key) ?? [];
    collections.delete(key);
    const removed = await removeOffline(keys);
    if (!removed) await persist();
    return removed;
};

export const clearOffline = async (): Promise<void> => {
    if (!offlineSupported) return;
    await writing;
    await clearFiles();
};
