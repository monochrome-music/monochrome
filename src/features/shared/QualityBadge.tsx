import { servedDetails, servedLabel } from '@/engine/api/probe';
import type { Quality, StreamProbe } from '@/engine/types';
import { useSetting } from '@/stores/settings';
import { Tooltip } from '@/ui';
import styles from './QualityBadge.module.css';

type QualityBadgeProps = { quality: Quality; served?: never } | { served: StreamProbe; quality?: never };

const Details = ({ served }: { served: StreamProbe }) => (
    <dl className={styles.details}>
        {servedDetails(served).map(([label, value]) => (
            <div key={label} className={styles.row}>
                <dt>{label}</dt>
                <dd>{value}</dd>
            </div>
        ))}
    </dl>
);

export function QualityBadge({ quality, served }: QualityBadgeProps) {
    const visible = useSetting('showQualityBadges');
    if (!visible) return null;
    if (served) {
        return (
            <Tooltip content={<Details served={served} />}>
                <span className={styles.badge}>{servedLabel(served)}</span>
            </Tooltip>
        );
    }
    return <span className={styles.badge}>{quality === 'LOSSLESS' ? 'FLAC' : 'AAC'}</span>;
}
