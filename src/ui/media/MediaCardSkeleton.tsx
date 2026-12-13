import clsx from 'clsx';
import { Skeleton } from '../display/Skeleton';
import styles from './MediaCardSkeleton.module.css';

export function MediaCardSkeleton({ round = false }: { round?: boolean }) {
    return (
        <div className={clsx(styles.card, round && styles.round)} aria-hidden="true">
            <Skeleton className={styles.cover} height="auto" radius={round ? 'full' : 'md'} />
            <Skeleton width="75%" height="1rem" radius="sm" />
            <Skeleton width="50%" height="0.875rem" radius="sm" />
        </div>
    );
}
