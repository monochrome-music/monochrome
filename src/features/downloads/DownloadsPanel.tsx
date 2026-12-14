import { Download } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { DownloadJob } from '@/engine/downloads';
import { formatNumber } from '@/i18n/format';
import { formatBytes } from '@/lib/format';
import { useDownloads } from '@/stores/downloads';
import { Button, EmptyState } from '@/ui';
import styles from './Downloads.module.css';
import { JobItem } from './JobItem';
import { isActive, totalSpeed } from './jobStatus';

function Group({ title, jobs, action }: { title: string; jobs: readonly DownloadJob[]; action?: ReactNode }) {
    if (!jobs.length) return null;
    return (
        <section className={styles.group}>
            <header className={styles.groupHead}>
                <h3>
                    {title}
                    <span className={styles.groupCount}>{formatNumber(jobs.length)}</span>
                </h3>
                {action}
            </header>
            <ul className={styles.jobs}>
                {jobs.map((job) => (
                    <JobItem key={job.id} job={job} />
                ))}
            </ul>
        </section>
    );
}

export function DownloadsPanel() {
    const jobs = useDownloads((state) => state.jobs);
    const active = jobs.filter(isActive);
    const finished = jobs.filter((job) => !isActive(job));
    const speed = totalSpeed(jobs);
    const { t } = useTranslation();

    return (
        <div className={styles.panel}>
            <header className={styles.head}>
                <div>
                    <h2 className={styles.heading}>{t('shared.downloads.title')}</h2>
                    <p className={styles.summary}>
                        {active.length
                            ? speed
                                ? t('shared.downloads.inProgressSpeed', {
                                      count: active.length,
                                      speed: formatBytes(speed),
                                  })
                                : t('shared.downloads.inProgress', { count: active.length })
                            : finished.length
                              ? finished.some((job) => job.status === 'completed' || job.status === 'partial')
                                  ? t('shared.downloads.allDone')
                                  : t('shared.downloads.nothingSaved')
                              : t('shared.downloads.nothingYet')}
                    </p>
                </div>
            </header>
            {jobs.length ? (
                <div className={styles.scroll}>
                    <Group title={t('shared.downloads.groupActive')} jobs={active} />
                    <Group
                        title={t('shared.downloads.groupFinished')}
                        jobs={finished}
                        action={
                            <Button size="sm" variant="ghost" onClick={() => useDownloads.getState().clearFinished()}>
                                {t('shared.downloads.clear')}
                            </Button>
                        }
                    />
                </div>
            ) : (
                <EmptyState
                    compact
                    icon={<Download />}
                    title={t('shared.downloads.empty')}
                    description={t('shared.downloads.emptyDescription')}
                />
            )}
        </div>
    );
}
