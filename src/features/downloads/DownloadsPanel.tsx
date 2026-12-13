import { Download } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DownloadJob } from '@/engine/downloads';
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
                    <span className={styles.groupCount}>{jobs.length}</span>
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

    return (
        <div className={styles.panel}>
            <header className={styles.head}>
                <div>
                    <h2 className={styles.heading}>Downloads</h2>
                    <p className={styles.summary}>
                        {active.length
                            ? `${active.length} in progress${speed ? ` · ${formatBytes(speed)}/s` : ''}`
                            : finished.length
                              ? finished.some((job) => job.status === 'completed' || job.status === 'partial')
                                  ? 'All done'
                                  : 'Nothing saved'
                              : 'Nothing yet'}
                    </p>
                </div>
            </header>
            {jobs.length ? (
                <div className={styles.scroll}>
                    <Group title="In progress" jobs={active} />
                    <Group
                        title="Finished"
                        jobs={finished}
                        action={
                            <Button size="sm" variant="ghost" onClick={() => useDownloads.getState().clearFinished()}>
                                Clear
                            </Button>
                        }
                    />
                </div>
            ) : (
                <EmptyState
                    compact
                    icon={<Download />}
                    title="No downloads"
                    description="Albums, playlists and tracks you download show up here."
                />
            )}
        </div>
    );
}
