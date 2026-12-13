import { Download, RotateCw, Trash2, X } from 'lucide-react';
import { describeFailedTracks, type DownloadJob } from '@/engine/downloads';
import { formatBytes } from '@/lib/format';
import { useDownloads } from '@/stores/downloads';
import { Button, Cover, Drawer, EmptyState, IconButton, ProgressBar, type ProgressBarProps } from '@/ui';
import styles from './Downloads.module.css';
import { TrackRows } from './TrackRows';

const ACTIVE = new Set(['queued', 'running']);
const RETRYABLE = new Set(['partial', 'failed', 'cancelled']);
const TONES: Partial<Record<DownloadJob['status'], ProgressBarProps['tone']>> = {
    completed: 'success',
    partial: 'warning',
    failed: 'danger',
};

const runningText = ({ label, failed, bytesPerSecond }: DownloadJob['progress']): string =>
    [
        label || 'Downloading…',
        failed ? `${failed} failed` : null,
        bytesPerSecond ? `${formatBytes(bytesPerSecond)}/s` : null,
    ]
        .filter(Boolean)
        .join(' · ');

const jobFraction = (job: DownloadJob): number | null => {
    if (job.status === 'completed' || job.status === 'partial') return 1;
    return ACTIVE.has(job.status) ? job.progress.fraction : 0;
};

const statusText = (job: DownloadJob): string => {
    if (job.status === 'queued') return 'Waiting…';
    if (job.status === 'running') return runningText(job.progress);
    if (job.status === 'cancelled') return 'Cancelled';
    if (job.status === 'failed') return job.error ?? 'Failed';
    if (job.status === 'partial' && job.outcome) {
        const names = describeFailedTracks(job.outcome.failedTitles);
        return `${job.outcome.failed} of ${job.outcome.total} failed${names ? `: ${names}` : ''}`;
    }
    return 'Done';
};

function JobRow({ job }: { job: DownloadJob }) {
    const { cancel, retry, remove } = useDownloads.getState();
    const active = ACTIVE.has(job.status);
    const tone = TONES[job.status] ?? 'default';
    const statusTone = job.status === 'running' && job.progress.failed ? 'warning' : tone;
    return (
        <li className={styles.job}>
            <Cover src={job.cover} size="sm" />
            <div className={styles.jobMain}>
                <span className={styles.jobTitle}>{job.title}</span>
                {job.subtitle && <span className={styles.jobSubtitle}>{job.subtitle}</span>}
                <ProgressBar value={jobFraction(job)} label={`${job.title} progress`} tone={tone} />
                <span
                    className={styles.jobStatus}
                    data-tone={statusTone}
                    title={job.outcome?.failedTitles?.join('\n') || undefined}
                >
                    {statusText(job)}
                </span>
                {job.status === 'running' && <TrackRows tracks={job.progress.tracks} />}
            </div>
            <div className={styles.jobActions}>
                {active ? (
                    <IconButton label={`Cancel ${job.title}`} icon={<X />} size="sm" onClick={() => cancel(job.id)} />
                ) : (
                    <>
                        {RETRYABLE.has(job.status) && (
                            <IconButton
                                label={`Retry ${job.title}`}
                                icon={<RotateCw />}
                                size="sm"
                                onClick={() => retry(job.id)}
                            />
                        )}
                        <IconButton
                            label={`Remove ${job.title}`}
                            icon={<Trash2 />}
                            size="sm"
                            onClick={() => remove(job.id)}
                        />
                    </>
                )}
            </div>
        </li>
    );
}

export function DownloadsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
    const jobs = useDownloads((state) => state.jobs);
    const finished = jobs.some((job) => !ACTIVE.has(job.status));
    return (
        <Drawer
            open={open}
            onClose={onClose}
            title="Downloads"
            actions={
                finished && (
                    <Button size="sm" variant="ghost" onClick={() => useDownloads.getState().clearFinished()}>
                        Clear finished
                    </Button>
                )
            }
        >
            {jobs.length ? (
                <ul className={styles.jobs}>
                    {jobs.map((job) => (
                        <JobRow key={job.id} job={job} />
                    ))}
                </ul>
            ) : (
                <EmptyState
                    compact
                    icon={<Download />}
                    title="No downloads"
                    description="Downloads you start show up here."
                />
            )}
        </Drawer>
    );
}
