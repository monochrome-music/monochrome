import { getAlbum } from '@/engine/api/catalog';
import { albumCoverTarget, customCover, customTrackCover } from '@/engine/covers';
import type { Album, Artist, Track } from '@/engine/types';
import { isAbortError } from '@/lib/async';
import { formatPathTemplate, sanitizeForFilename } from '@/lib/template';
import { sectionEntries, type BulkStats, type CollectionSection, type UnfinishedSection } from './collection';
import { getCoverBlob } from './cover';
import { releaseYear } from './filename';
import type { DownloadQuality } from './formats';
import { BulkMeter, type MeterSnapshot } from './meter';
import { albumContextFromTracks } from './metadata';
import { getDownloadSettings } from './settings';
import type { DownloadWriter, WriterEntry } from './writers';

export interface BulkProgress extends MeterSnapshot {
    sectionCount: number;
    sectionIndex: number;
    sectionTotal: number;
    failed: number;
}

export interface BulkPlan {
    kind: CollectionSection['kind'];
    name: string;
    folder: string;
    trackCount: number;
    sections(signal: AbortSignal): AsyncGenerator<CollectionSection>;
    sectionCount: number;
}

const SPEED_TICK_MS = 1000;

const today = () => new Date().toISOString().slice(0, 10);

const albumFolder = (album: Album): string =>
    formatPathTemplate(getDownloadSettings().folderTemplate, {
        albumTitle: album.title,
        albumArtist: album.artist.name,
        year: releaseYear(album.releaseDate),
    });

const albumSection = async (album: Album, tracks: readonly Track[], root = ''): Promise<CollectionSection> => {
    const folder = albumFolder(album);
    return {
        kind: 'album',
        folder: root ? `${root}/${folder}` : folder,
        baseName: root ? album.title : folder,
        tracks,
        info: {
            id: album.id,
            title: album.title,
            artist: album.artist.name,
            releaseDate: album.releaseDate,
            cover: album.cover,
        },
        cover: await getCoverBlob(album.cover, undefined, customCover(albumCoverTarget(album))?.blob),
        context: albumContextFromTracks(album, tracks),
    };
};

const single = (
    plan: Omit<BulkPlan, 'sections' | 'sectionCount'>,
    make: () => Promise<CollectionSection>
): BulkPlan => ({
    ...plan,
    sectionCount: 1,
    async *sections() {
        yield await make();
    },
});

export const albumPlan = (album: Album, tracks: readonly Track[]): BulkPlan =>
    single({ kind: 'album', name: album.title, folder: albumFolder(album), trackCount: tracks.length }, () =>
        albumSection(album, tracks)
    );

export const playlistPlan = (title: string, tracks: readonly Track[], id: string | null = null): BulkPlan => {
    const folder = formatPathTemplate(getDownloadSettings().folderTemplate, {
        albumTitle: title,
        albumArtist: 'Playlist',
        year: new Date().getFullYear(),
    });
    return single({ kind: 'playlist', name: title, folder, trackCount: tracks.length }, async () => {
        const first = tracks.find((track) => track.album?.cover);
        return {
            kind: 'playlist',
            folder,
            baseName: folder,
            tracks,
            info: { id, title },
            cover: await getCoverBlob(first?.album?.cover, undefined, first && customTrackCover(first)?.blob),
        };
    });
};

const datedPlan = (kind: 'queue' | 'liked', name: string, tracks: readonly Track[]): BulkPlan => {
    const folder = `${name} - ${today()}`;
    return single({ kind, name, folder, trackCount: tracks.length }, async () => ({
        kind,
        folder,
        baseName: folder,
        tracks,
        info: { title: folder },
        cover: null,
    }));
};

export const queuePlan = (tracks: readonly Track[]): BulkPlan => datedPlan('queue', 'Queue', tracks);

export const likedPlan = (tracks: readonly Track[]): BulkPlan => datedPlan('liked', 'Liked Tracks', tracks);

export const discographyPlan = (artist: Pick<Artist, 'name'>, releases: readonly Album[]): BulkPlan => {
    const root = `${sanitizeForFilename(artist.name)} discography`;
    return {
        kind: 'discography',
        name: artist.name,
        folder: root,
        trackCount: releases.reduce((sum, album) => sum + album.numberOfTracks, 0),
        sectionCount: releases.length,
        async *sections(signal) {
            const seen = new Set<string>();
            for (const release of releases) {
                signal.throwIfAborted();
                const page = await getAlbum(release.id, { signal }).catch((error: unknown) => {
                    if (isAbortError(error)) throw error;
                    return null;
                });
                if (!page) continue;
                const section = await albumSection(page.album, page.tracks, root);
                if (seen.has(section.folder))
                    section.folder = `${section.folder} [${sanitizeForFilename(page.album.id)}]`;
                seen.add(section.folder);
                yield section;
            }
        },
    };
};

interface RunBulkOptions {
    signal: AbortSignal;
    onProgress?: (progress: BulkProgress) => void;
}

interface BulkRemainder {
    stats: BulkStats;
    unfinished: readonly UnfinishedSection[];
}

const runBulk = async (
    plan: BulkPlan,
    quality: DownloadQuality,
    writer: DownloadWriter,
    { signal, onProgress }: RunBulkOptions,
    previous: BulkRemainder | null
): Promise<BulkRemainder> => {
    const stats: BulkStats = {
        total: previous?.stats.total ?? 0,
        failed: 0,
        firstError: null,
        failedTitles: [],
        lossyTitles: [...(previous?.stats.lossyTitles ?? [])],
    };
    const unfinished: UnfinishedSection[] = [];
    const sectionCount = previous?.unfinished.length ?? plan.sectionCount;
    const written = new Set<string>();
    let sectionIndex = 0;
    let sectionTotal = 0;
    const report = (): void =>
        onProgress?.({ ...meter.snapshot(), sectionCount, sectionIndex, sectionTotal, failed: stats.failed });
    const meter = new BulkMeter(report);
    async function* section(entry: CollectionSection, resume?: UnfinishedSection): AsyncGenerator<WriterEntry> {
        for (const path of resume?.paths ?? []) if (path) written.add(`${entry.folder}/${path}`);
        sectionTotal = resume?.missing.length ?? entry.tracks.length;
        const options = { quality, stats, signal, meter, unfinished, ...(resume ? { resume } : {}) };
        for await (const file of sectionEntries(entry, options)) {
            if (written.has(file.name)) continue;
            written.add(file.name);
            yield file;
        }
        sectionIndex += 1;
    }
    async function* files(): AsyncGenerator<WriterEntry> {
        if (previous) {
            for (const resume of previous.unfinished) yield* section(resume.section, resume);
            return;
        }
        for await (const entry of plan.sections(signal)) {
            stats.total += entry.tracks.length;
            yield* section(entry);
        }
    }
    const ticker = setInterval(report, SPEED_TICK_MS);
    try {
        await (previous ? (writer.remainder ?? writer) : writer).write(files());
    } finally {
        clearInterval(ticker);
    }
    signal.throwIfAborted();
    return { stats, unfinished };
};

export const bulkRunner = (
    plan: BulkPlan,
    quality: DownloadQuality,
    writer: DownloadWriter
): ((options: RunBulkOptions) => Promise<BulkStats>) => {
    let remainder: BulkRemainder | null = null;
    return async (options) => {
        const result = await runBulk(plan, quality, writer, options, remainder);
        const { failed, total } = result.stats;
        remainder = failed && failed < total ? result : null;
        return result.stats;
    };
};
