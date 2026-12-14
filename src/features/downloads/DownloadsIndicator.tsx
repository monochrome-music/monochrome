import { Popover } from '@base-ui/react/popover';
import { Download } from 'lucide-react';
import { use, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n';
import { useDownloads } from '@/stores/downloads';
import { toast } from '@/ui';
import { PortalContext } from '@/ui/overlay/portalContext';
import styles from './Downloads.module.css';
import { DownloadsPanel } from './DownloadsPanel';
import { isActive, overallFraction } from './jobStatus';
import { ProgressRing } from './ProgressRing';

export function DownloadsIndicator() {
    const [open, setOpen] = useState(false);
    const root = use(PortalContext);
    const jobs = useDownloads((state) => state.jobs);
    const lastError = useDownloads((state) => state.lastError);
    const active = jobs.filter(isActive).length;
    const { t } = useTranslation();

    useEffect(() => {
        if (!lastError) return;
        toast.error(i18n.t('shared.downloads.failed'), { description: lastError });
        useDownloads.getState().dismissError();
    }, [lastError]);

    if (!jobs.length && !open) return null;
    return (
        <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger
                className={styles.indicator}
                aria-label={active ? t('shared.downloads.activeLabel', { count: active }) : t('shared.downloads.title')}
                data-active={active > 0 || undefined}
            >
                <ProgressRing value={overallFraction(jobs)}>
                    <Download />
                </ProgressRing>
                {active > 1 && <span className={styles.count}>{active}</span>}
            </Popover.Trigger>
            <Popover.Portal container={root ?? undefined}>
                <Popover.Positioner
                    className={styles.positioner}
                    side="bottom"
                    align="end"
                    sideOffset={8}
                    collisionPadding={8}
                >
                    <Popover.Popup className={styles.popup}>
                        <DownloadsPanel />
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    );
}
