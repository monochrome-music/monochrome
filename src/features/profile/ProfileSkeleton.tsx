import { useTranslation } from 'react-i18next';
import { MediaCardSkeleton, MediaGrid, Skeleton } from '@/ui';
import styles from './Profile.module.css';

export function ProfileSkeleton() {
    const { t } = useTranslation();
    return (
        <div aria-busy="true" aria-label={t('account.profile.loading')}>
            <header className={styles.header}>
                <div className={styles.banner} />
                <div className={styles.identity}>
                    <Skeleton
                        className={styles.avatar}
                        width="var(--profile-avatar)"
                        height="var(--profile-avatar)"
                        radius="full"
                    />
                    <Skeleton width="12rem" height="var(--text-2xl)" radius="sm" />
                    <Skeleton width="6rem" height="var(--text-sm)" radius="full" />
                </div>
            </header>
            <MediaGrid>
                {Array.from({ length: 4 }, (_, index) => (
                    <MediaCardSkeleton key={index} />
                ))}
            </MediaGrid>
        </div>
    );
}
