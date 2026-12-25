import { getTrack } from '@/engine/api/catalog';
import { buildLrc, buildTtml, type LyricsData } from '@/engine/lyrics';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Track } from '@/engine/types';
import { sanitizeForFilename } from '@/lib/template';
import { getTrackArtists, getTrackDiscNumber, getTrackTitle } from '@/lib/track';
import { buildTrackFilename, discFolder, withExtension } from './filename';
import type { DownloadQuality } from './formats';
import { albumContextFromTracks, type AlbumContext } from './metadata';
import {
    generateCUE,
    generateJSON,
    generateM3U,
    generateM3U8,
    generateNFO,
    type CollectionInfo,
    type CollectionKind,
} from './playlist-files';
import type { BulkMeter } from './meter';
import { settleWithRetry } from './parallel';
import { getDownloadSettings } from './settings';
import { downloadTrackBlob } from './track';
import { writerEntry, type WriterEntry } from './writers';

export interface CollectionSection {
    kind: CollectionKind;
    folder: string;
    baseName: string;
    tracks: readonly Track[];
    info: CollectionInfo;
    cover: Blob | null;
    context?: AlbumContext;
}

export interface BulkStats {
    total: number;
    failed: number;
    firstError: string | null;
    failedTitles: string[];
    lossyTitles: string[];
}

export interface UnfinishedSection {
    section: CollectionSection;
    discs: number[] | null;
    paths: readonly (string | null)[];
    missing: readonly number[];
}

interface SectionOptions {
    quality: DownloadQuality;
    stats: BulkStats;
    signal: AbortSignal;
    meter: BulkMeter;
    unfinished: UnfinishedSection[];
    resume?: UnfinishedSection;
}

const resolveDiscs = async (tracks: readonly Track[], signal: AbortSignal): Promise<number[] | null> => {
    if (!getSetting(SETTINGS.playlistSeparateDiscs)) return null;
    const explicit = tracks.map((track) => getTrackDiscNumber(track));
    if (new Set(explicit.filter(Boolean)).size > 1) return explicit.map((disc) => disc ?? 1);
    const hydrated = await Promise.all(
        tracks.map((track, index) =>
            explicit[index]
                ? explicit[index]
                : getTrack(track.id, { signal })
                      .then((full) => getTrackDiscNumber(full))
                      .catch(() => null)
        )
    );
    return new Set(hydrated.filter(Boolean)).size > 1 ? hydrated.map((disc) => disc ?? 1) : null;
};

function* lyricsEntries(path: string, lyrics: LyricsData | null, track: Track): Generator<WriterEntry> {
    if (!lyrics) return;
    const lrc = buildLrc(lyrics, track);
    if (lrc) yield writerEntry(withExtension(path, 'lrc'), lrc);
    const ttml = buildTtml(lyrics, track);
    if (ttml) yield writerEntry(withExtension(path, 'ttml'), ttml);
}

function* sidecars(section: CollectionSection, paths: readonly (string | null)[]): Generator<WriterEntry> {
    const { kind, folder, info, tracks } = section;
    const base = `${folder}/${sanitizeForFilename(section.baseName)}`;
    if (getSetting(SETTINGS.playlistGenerateNfo)) yield writerEntry(`${base}.nfo`, generateNFO(info, tracks, kind));
    if (getSetting(SETTINGS.playlistGenerateJson)) {
        yield writerEntry(
            `${base}.json`,
            generateJSON(info, tracks, kind, kind === 'album' ? (info.artist ?? null) : null)
        );
    }
    if (kind === 'album' && getSetting(SETTINGS.playlistGenerateCue)) {
        const discs = new Map<number, number[]>();
        tracks.forEach((track, index) => {
            const disc = getTrackDiscNumber(track) ?? 1;
            discs.set(disc, [...(discs.get(disc) ?? []), index]);
        });
        for (const [disc, indexes] of discs) {
            const suffix = discs.size > 1 ? ` - Disc ${disc}` : '';
            const cue = generateCUE(
                info,
                indexes.map((index) => tracks[index] as Track),
                indexes.map((index) => paths[index] ?? null)
            );
            yield writerEntry(`${base}${suffix}.cue`, cue);
        }
    }
    if (getSetting(SETTINGS.playlistGenerateM3u)) yield writerEntry(`${base}.m3u`, generateM3U(info, tracks, paths));
    if (getSetting(SETTINGS.playlistGenerateM3u8)) yield writerEntry(`${base}.m3u8`, generateM3U8(info, tracks, paths));
}

const displayTitle = (track: Track): string => {
    const artist = getTrackArtists(track, { fallback: '' });
    return artist ? `${artist} - ${getTrackTitle(track)}` : getTrackTitle(track);
};

const SEQUENCED: ReadonlySet<CollectionKind> = new Set(['playlist', 'queue', 'liked']);

export async function* sectionEntries(
    section: CollectionSection,
    options: SectionOptions
): AsyncGenerator<WriterEntry> {
    const { quality, stats, signal, meter, unfinished, resume } = options;
    const { folder, tracks } = section;
    if (section.cover && getSetting(SETTINGS.playlistIncludeCover))
        yield writerEntry(`${folder}/cover.jpg`, section.cover);
    const discs = resume ? resume.discs : await resolveDiscs(tracks, signal);
    const context = section.context ?? (section.kind === 'album' ? albumContextFromTracks(null, tracks) : undefined);
    const template = getDownloadSettings().filenameTemplate;
    const paths: (string | null)[] = resume ? [...resume.paths] : tracks.map(() => null);
    const wanted = resume?.missing ?? tracks.map((_, index) => index);
    const missing: number[] = [];
    meter.resetSection();
    const download = async (track: Track) => {
        const id = meter.start(getTrackTitle(track));
        try {
            return await downloadTrackBlob(track, quality, {
                signal,
                hedge: 'bulk',
                ...(context ? { context } : {}),
                onProgress: (progress) => meter.update(id, progress),
            });
        } finally {
            meter.finish(id);
        }
    };
    const items = wanted.map((index) => tracks[index] as Track);
    for await (const result of settleWithRetry(items, download, { signal })) {
        const index = wanted[result.index] as number;
        if (!result.ok) {
            missing.push(index);
            stats.failed += 1;
            stats.firstError ??= result.error instanceof Error ? result.error.message : String(result.error);
            stats.failedTitles.push(displayTitle(result.item));
            continue;
        }
        const { value } = result;
        if (value.lossy) stats.lossyTitles.push(displayTitle(result.item));
        const sequence = SEQUENCED.has(section.kind) ? index + 1 : null;
        const filename = buildTrackFilename(template, value.track, value.extension, sequence);
        const relative = discs ? `${discFolder(discs[index] ?? 1)}/${filename}` : filename;
        paths[index] = relative;
        yield writerEntry(`${folder}/${relative}`, value.blob);
        yield* lyricsEntries(`${folder}/${relative}`, value.lyrics, result.item);
    }
    if (missing.length) unfinished.push({ section, discs, paths, missing: missing.sort((a, b) => a - b) });
    yield* sidecars(section, paths);
}
