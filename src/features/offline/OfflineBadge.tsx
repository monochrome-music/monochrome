import { CircleArrowDown } from 'lucide-react';
import { offlineSupported } from '@/engine/offline/files';
import { useOfflineStatus } from '@/stores/offline';
import styles from './OfflineBadge.module.css';

export function OfflineBadge({ id }: { id: string }) {
    const saved = useOfflineStatus(id) === 'saved';
    if (!offlineSupported || !saved) return null;
    return (
        <span className={styles.badge} title="Downloaded">
            <CircleArrowDown aria-label="Downloaded" />
        </span>
    );
}
