import { useTranslation } from 'react-i18next';
import { Skeleton } from '../display/Skeleton';
import { MediaCardSkeleton } from '../media/MediaCardSkeleton';
import { MediaGrid } from '../media/MediaGrid';
import { TrackList } from '../tracks/TrackList';
import { TrackRowSkeleton } from '../tracks/TrackRowSkeleton';
import styles from './PageSkeleton.module.css';

function HeroSkeleton({ round = false }: { round?: boolean }) {
    return (
        <div className={styles.hero} aria-hidden="true">
            <Skeleton
                className={styles.cover}
                width="var(--hero-cover)"
                height="var(--hero-cover)"
                radius={round ? 'full' : 'md'}
            />
            <div className={styles.details}>
                <Skeleton width="4rem" height="var(--text-sm)" radius="sm" />
                <Skeleton width="60%" height="var(--text-display)" radius="sm" />
                <Skeleton width="40%" height="var(--text-sm)" radius="sm" />
                <div className={styles.actions}>
                    <Skeleton width="8rem" height="var(--size-md)" radius="full" />
                    <Skeleton width="var(--size-md)" height="var(--size-md)" radius="full" />
                    <Skeleton width="var(--size-md)" height="var(--size-md)" radius="full" />
                </div>
            </div>
        </div>
    );
}

export function TrackListSkeleton({ count = 8, showAlbum = false }: { count?: number; showAlbum?: boolean }) {
    const { t } = useTranslation();
    return (
        <TrackList showAlbum={showAlbum} label={t('shell.ui.skeleton.tracks')}>
            {Array.from({ length: count }, (_, index) => (
                <TrackRowSkeleton key={index} showAlbum={showAlbum} />
            ))}
        </TrackList>
    );
}

export function CardGridSkeleton({ count = 6, round = false }: { count?: number; round?: boolean }) {
    return (
        <MediaGrid>
            {Array.from({ length: count }, (_, index) => (
                <MediaCardSkeleton key={index} round={round} />
            ))}
        </MediaGrid>
    );
}

interface PageSkeletonProps {
    round?: boolean;
    body?: 'tracks' | 'cards';
}

export function PageSkeleton({ round = false, body = 'tracks' }: PageSkeletonProps) {
    const { t } = useTranslation();
    return (
        <div role="status" aria-label={t('shell.ui.skeleton.page')}>
            <HeroSkeleton round={round} />
            {body === 'tracks' ? <TrackListSkeleton /> : <CardGridSkeleton count={4} />}
        </div>
    );
}
