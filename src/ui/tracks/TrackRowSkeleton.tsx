import { Skeleton } from '../display/Skeleton';
import styles from './Track.module.css';

export function TrackRowSkeleton({ showAlbum = false }: { showAlbum?: boolean }) {
    return (
        <div className={styles.row} aria-hidden="true">
            <div className={styles.lead}>
                <Skeleton width="var(--size-md)" height="var(--size-md)" radius="sm" />
            </div>
            <div className={styles.main}>
                <Skeleton width="45%" height="0.9rem" radius="sm" />
                <Skeleton width="25%" height="0.8rem" radius="sm" />
            </div>
            {showAlbum && (
                <div className={styles.album}>
                    <Skeleton width="60%" height="0.8rem" radius="sm" />
                </div>
            )}
            <div className={styles.duration}>
                <Skeleton width="2.5rem" height="0.8rem" radius="sm" />
            </div>
            <div className={styles.actions} />
        </div>
    );
}
