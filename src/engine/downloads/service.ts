import { trackCoverTarget } from '@/engine/covers';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Track } from '@/engine/types';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import { bulkRunner, type BulkPlan, type BulkProgress } from './bulk';
import { prepareBulkWriter, prepareSingleWriter } from './destination';
import { toDownloadQuality, type DownloadQuality } from './formats';
import { keepDownloadHistory } from './history';
import { DownloadManager, type JobProgress } from './manager';
import { progressFraction, type TrackProgress } from './progress';
import { SpeedMeter } from './meter';
import { loadDownloadSettings } from './settings';
import { runSingleDownload } from './single';

export const downloadManager = new DownloadManager();

keepDownloadHistory(downloadManager);

export const currentDownloadQuality = (): DownloadQuality => toDownloadQuality(getSetting(SETTINGS.downloadQuality));

const PHASE_LABELS: Record<TrackProgress['phase'], MessageKey> = {
    resolving: 'engine.downloads.phase.resolving',
    downloading: 'engine.downloads.phase.downloading',
    converting: 'engine.downloads.phase.converting',
    tagging: 'engine.downloads.phase.tagging',
};

export const trackReport = (progress: TrackProgress, speed?: SpeedMeter): Partial<JobProgress> => {
    const report: Partial<JobProgress> = {
        fraction: progressFraction(progress),
        label: i18n.t(PHASE_LABELS[progress.phase]),
    };
    if (progress.phase !== 'downloading') return { ...report, bytesPerSecond: 0, receivedBytes: 0 };
    return {
        ...report,
        receivedBytes: progress.receivedBytes,
        totalBytes: progress.totalBytes,
        bytesPerSecond: speed ? speed.sample(progress.receivedBytes) : 0,
    };
};

export const enqueueTrackDownload = async (
    track: Track,
    quality: DownloadQuality = currentDownloadQuality()
): Promise<string | null> => {
    const key = `track-${track.id}`;
    if (downloadManager.isActive(key)) return null;
    await loadDownloadSettings();
    const writer = await prepareSingleWriter();
    return downloadManager.enqueue({
        key,
        kind: 'track',
        title: getTrackTitle(track),
        subtitle: getTrackArtists(track),
        cover: track.album?.cover ?? null,
        coverKey: trackCoverTarget(track).key,
        total: 1,
        run: async ({ signal, report }) => {
            const speed = new SpeedMeter();
            const { lossy } = await runSingleDownload(track, quality, writer, {
                signal,
                onProgress: (progress) => report(trackReport(progress, speed)),
            });
            return {
                total: 1,
                failed: 0,
                firstError: null,
                lossyTitles: lossy ? [getTrackTitle(track)] : [],
            };
        },
    });
};

const bulkReport = (plan: BulkPlan, progress: BulkProgress): Partial<JobProgress> => {
    const sectionShare = progress.sectionTotal ? progress.done / progress.sectionTotal : 1;
    const multi = plan.sectionCount > 1;
    const total = multi ? progress.sectionCount : progress.sectionTotal || plan.trackCount;
    const position = multi ? progress.sectionIndex + sectionShare : progress.done;
    const current = Math.min(total, Math.floor(position));
    return {
        fraction: total ? Math.min(position / total, 1) : null,
        label: multi
            ? i18n.t('engine.downloads.progress.releases', { current, count: total })
            : i18n.t('engine.downloads.progress.tracks', { current, count: total }),
        current,
        total,
        failed: progress.failed,
        tracks: progress.tracks,
        bytesPerSecond: progress.bytesPerSecond,
    };
};

export const enqueueBulkDownload = async (
    plan: BulkPlan,
    options: { quality?: DownloadQuality; cover?: string | null } = {}
): Promise<string | null> => {
    const key = `${plan.kind}-${plan.folder}`;
    if (downloadManager.isActive(key)) return null;
    await loadDownloadSettings();
    const writer = await prepareBulkWriter(plan.folder);
    const quality = options.quality ?? currentDownloadQuality();
    const run = bulkRunner(plan, quality, writer);
    return downloadManager.enqueue({
        key,
        kind: plan.kind,
        title: plan.name,
        subtitle: plan.sectionCount > 1 ? `${plan.sectionCount} releases` : `${plan.trackCount} tracks`,
        cover: options.cover ?? null,
        total: plan.sectionCount > 1 ? plan.sectionCount : plan.trackCount,
        run: ({ signal, report }) => run({ signal, onProgress: (progress) => report(bulkReport(plan, progress)) }),
    });
};
