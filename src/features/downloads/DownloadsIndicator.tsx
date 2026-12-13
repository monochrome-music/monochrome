import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useDownloads } from '@/stores/downloads';
import { toast } from '@/ui';
import styles from './Downloads.module.css';
import { DownloadsDrawer } from './DownloadsDrawer';

export function DownloadsIndicator() {
    const [open, setOpen] = useState(false);
    const jobs = useDownloads((state) => state.jobs);
    const lastError = useDownloads((state) => state.lastError);
    const active = jobs.filter((job) => job.status === 'queued' || job.status === 'running').length;

    useEffect(() => {
        if (!lastError) return;
        toast.error('Download failed', { description: lastError });
        useDownloads.getState().dismissError();
    }, [lastError]);

    if (!jobs.length && !open) return null;
    return (
        <>
            <button
                type="button"
                className={styles.indicator}
                aria-label={active ? `Downloads, ${active} active` : 'Downloads'}
                data-active={active > 0 || undefined}
                onClick={() => setOpen(true)}
            >
                <Download />
                {active > 0 && <span className={styles.count}>{active}</span>}
            </button>
            <DownloadsDrawer open={open} onClose={() => setOpen(false)} />
        </>
    );
}
