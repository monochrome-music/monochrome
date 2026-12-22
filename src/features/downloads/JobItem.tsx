import { AlertTriangle, Check, ChevronDown, RotateCw, X } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { DownloadJob } from '@/engine/downloads';
import { useCovers } from '@/stores/customCovers';
import { useDownloads } from '@/stores/downloads';
import { Cover, IconButton } from '@/ui';
import styles from './Downloads.module.css';
import { canRetry, isActive, jobDetail, jobFraction, jobTone, percent } from './jobStatus';

function StatusBadge({ job }: { job: DownloadJob }) {
    const tone = jobTone(job);
    if (isActive(job)) return null;
    const icon = tone === 'success' ? <Check /> : tone === 'default' ? <X /> : <AlertTriangle />;
    return (
        <span className={styles.badge} data-tone={tone} aria-hidden="true">
            {icon}
        </span>
    );
}

function TrackProgress({ job }: { job: DownloadJob }) {
    const { t } = useTranslation();
    return (
        <ul className={styles.tracks}>
            {job.progress.tracks.map((track) => (
                <li key={track.id} className={styles.track}>
                    <span className={styles.trackTitle}>{track.title}</span>
                    <span className={styles.trackPct}>
                        {track.phase === 'converting' ? t('shared.downloads.converting') : percent(track.fraction)}
                    </span>
                    <span className={styles.trackBar} style={{ '--fraction': track.fraction } as CSSProperties} />
                </li>
            ))}
        </ul>
    );
}

export function JobItem({ job }: { job: DownloadJob }) {
    const { cancel, retry, remove } = useDownloads.getState();
    const covers = useCovers();
    const [expanded, setExpanded] = useState(false);
    const { t } = useTranslation();
    const active = isActive(job);
    const fraction = jobFraction(job);
    const hasTracks = job.status === 'running' && job.progress.tracks.length > 0;
    const outcomeTitles = [...(job.outcome?.failedTitles ?? []), ...(job.outcome?.lossyTitles ?? [])].join('\n');

    return (
        <li className={styles.job} data-status={job.status} data-tone={jobTone(job)}>
            <div className={styles.art}>
                <Cover src={covers.target({ key: job.coverKey ?? '', cover: job.cover }, 160)} size="sm" />
                <StatusBadge job={job} />
            </div>
            <div className={styles.body}>
                <div className={styles.titleRow}>
                    <span className={styles.title}>{job.title}</span>
                    {job.status === 'running' && <span className={styles.pct}>{percent(fraction)}</span>}
                </div>
                {job.subtitle && <span className={styles.subtitle}>{job.subtitle}</span>}
                {active && (
                    <span
                        className={styles.bar}
                        data-queued={job.status === 'queued' || undefined}
                        style={{ '--fraction': fraction } as CSSProperties}
                        role="progressbar"
                        aria-label={t('shared.downloads.progressLabel', { title: job.title })}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={job.status === 'queued' ? undefined : Math.round(fraction * 100)}
                    />
                )}
                <span className={styles.detail} title={outcomeTitles || undefined}>
                    {jobDetail(job)}
                </span>
                {hasTracks && expanded && <TrackProgress job={job} />}
            </div>
            <div className={styles.actions}>
                {hasTracks && (
                    <IconButton
                        label={expanded ? t('shared.downloads.hideTracks') : t('shared.downloads.showTracks')}
                        icon={<ChevronDown className={styles.chevron} data-open={expanded || undefined} />}
                        size="sm"
                        onClick={() => setExpanded(!expanded)}
                    />
                )}
                {canRetry(job) && (
                    <IconButton
                        label={t('shared.downloads.retry', { title: job.title })}
                        icon={<RotateCw />}
                        size="sm"
                        onClick={() => retry(job.id)}
                    />
                )}
                <IconButton
                    label={
                        active
                            ? t('shared.downloads.cancel', { title: job.title })
                            : t('shared.downloads.remove', { title: job.title })
                    }
                    icon={<X />}
                    size="sm"
                    onClick={() => (active ? cancel(job.id) : remove(job.id))}
                />
            </div>
        </li>
    );
}
