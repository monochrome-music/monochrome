import { CircleArrowDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { offlineSupported } from '@/engine/offline/files';
import { useOfflineStatus } from '@/stores/offline';
import styles from './OfflineBadge.module.css';

export function OfflineBadge({ id }: { id: string }) {
    const saved = useOfflineStatus(id) === 'saved';
    const { t } = useTranslation();
    if (!offlineSupported || !saved) return null;
    return (
        <span className={styles.badge} title={t('shared.offline.downloaded')}>
            <CircleArrowDown aria-label={t('shared.offline.downloaded')} />
        </span>
    );
}
