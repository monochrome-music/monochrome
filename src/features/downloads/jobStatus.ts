import { describeFailedTracks, type DownloadJob } from '@/engine/downloads';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import { formatBytes } from '@/lib/format';

export type JobTone = 'default' | 'success' | 'warning' | 'danger';

export const isActive = (job: DownloadJob) => job.status === 'queued' || job.status === 'running';

export const canRetry = (job: DownloadJob) =>
    job.retryable && (job.status === 'partial' || job.status === 'failed' || job.status === 'cancelled');

export const jobFraction = (job: DownloadJob): number => {
    if (job.status === 'completed' || job.status === 'partial') return 1;
    return job.status === 'running' ? (job.progress.fraction ?? 0) : 0;
};

export const jobTone = (job: DownloadJob): JobTone => {
    if (job.status === 'completed') return job.outcome?.lossyTitles?.length ? 'warning' : 'success';
    if (job.status === 'partial') return 'warning';
    if (job.status === 'failed') return 'danger';
    return job.status === 'running' && job.progress.failed ? 'warning' : 'default';
};

const lossyDetail = (job: DownloadJob): string | null => {
    const titles = job.outcome?.lossyTitles;
    if (!titles?.length) return null;
    return (job.outcome?.total ?? 1) > 1
        ? i18n.t('shared.downloads.detail.lossyNames', { names: describeFailedTracks(titles) })
        : i18n.t('shared.downloads.detail.lossy');
};

const savedDetail = (job: DownloadJob): string => {
    if (job.status === 'partial' && job.outcome) {
        const names = describeFailedTracks(job.outcome.failedTitles);
        const counts = { failed: job.outcome.failed, total: job.outcome.total };
        return names
            ? i18n.t('shared.downloads.detail.partialNames', { ...counts, names })
            : i18n.t('shared.downloads.detail.partial', counts);
    }
    return job.outcome && job.outcome.total > 1
        ? i18n.t('shared.downloads.detail.savedMany', { count: job.outcome.total })
        : i18n.t('shared.downloads.detail.saved');
};

export const jobDetail = (job: DownloadJob): string => {
    const { progress } = job;
    if (job.status === 'queued') return i18n.t('shared.downloads.detail.waiting');
    if (job.status === 'running') {
        const size = progress.receivedBytes
            ? progress.totalBytes
                ? i18n.t('shared.downloads.detail.sizeOf', {
                      received: formatBytes(progress.receivedBytes),
                      total: formatBytes(progress.totalBytes),
                  })
                : formatBytes(progress.receivedBytes)
            : null;
        return [
            progress.total > 1
                ? i18n.t('shared.downloads.detail.countOf', { current: progress.current, total: progress.total })
                : (size ?? (progress.label || i18n.t('shared.downloads.detail.downloading'))),
            progress.failed ? i18n.t('shared.downloads.detail.failedCount', { count: progress.failed }) : null,
            progress.bytesPerSecond
                ? i18n.t('shared.downloads.detail.speed', { speed: formatBytes(progress.bytesPerSecond) })
                : null,
        ]
            .filter(Boolean)
            .join(' · ');
    }
    if (job.status === 'cancelled') return i18n.t('shared.downloads.detail.cancelled');
    if (job.status === 'failed') return job.error ?? i18n.t('shared.downloads.detail.failed');
    return [savedDetail(job), lossyDetail(job)].filter(Boolean).join(' · ');
};

export const percent = (fraction: number) => formatNumber(fraction, { style: 'percent', maximumFractionDigits: 0 });

export const overallFraction = (jobs: readonly DownloadJob[]): number | null => {
    const active = jobs.filter(isActive);
    if (!active.length) return null;
    return active.reduce((sum, job) => sum + jobFraction(job), 0) / active.length;
};

export const totalSpeed = (jobs: readonly DownloadJob[]): number =>
    jobs.reduce((sum, job) => sum + (job.status === 'running' ? job.progress.bytesPerSecond : 0), 0);
