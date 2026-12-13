import { describeFailedTracks, type DownloadJob } from '@/engine/downloads';
import { formatBytes } from '@/lib/format';

export type JobTone = 'default' | 'success' | 'warning' | 'danger';

export const isActive = (job: DownloadJob) => job.status === 'queued' || job.status === 'running';

export const canRetry = (job: DownloadJob) =>
    job.status === 'partial' || job.status === 'failed' || job.status === 'cancelled';

export const jobFraction = (job: DownloadJob): number => {
    if (job.status === 'completed' || job.status === 'partial') return 1;
    return job.status === 'running' ? (job.progress.fraction ?? 0) : 0;
};

export const jobTone = (job: DownloadJob): JobTone => {
    if (job.status === 'completed') return 'success';
    if (job.status === 'partial') return 'warning';
    if (job.status === 'failed') return 'danger';
    return job.status === 'running' && job.progress.failed ? 'warning' : 'default';
};

export const jobDetail = (job: DownloadJob): string => {
    const { progress } = job;
    if (job.status === 'queued') return 'Waiting to start';
    if (job.status === 'running') {
        const size = progress.receivedBytes
            ? progress.totalBytes
                ? `${formatBytes(progress.receivedBytes)} of ${formatBytes(progress.totalBytes)}`
                : formatBytes(progress.receivedBytes)
            : null;
        return [
            progress.total > 1
                ? `${progress.current} of ${progress.total}`
                : (size ?? (progress.label || 'Downloading')),
            progress.failed ? `${progress.failed} failed` : null,
            progress.bytesPerSecond ? `${formatBytes(progress.bytesPerSecond)}/s` : null,
        ]
            .filter(Boolean)
            .join(' · ');
    }
    if (job.status === 'cancelled') return 'Cancelled';
    if (job.status === 'failed') return job.error ?? 'Failed';
    if (job.status === 'partial' && job.outcome) {
        const names = describeFailedTracks(job.outcome.failedTitles);
        return `${job.outcome.failed} of ${job.outcome.total} failed${names ? ` · ${names}` : ''}`;
    }
    return job.outcome && job.outcome.total > 1 ? `${job.outcome.total} tracks saved` : 'Saved';
};

export const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export const overallFraction = (jobs: readonly DownloadJob[]): number | null => {
    const active = jobs.filter(isActive);
    if (!active.length) return null;
    return active.reduce((sum, job) => sum + jobFraction(job), 0) / active.length;
};

export const totalSpeed = (jobs: readonly DownloadJob[]): number =>
    jobs.reduce((sum, job) => sum + (job.status === 'running' ? job.progress.bytesPerSecond : 0), 0);
