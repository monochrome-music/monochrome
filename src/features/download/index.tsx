import { useEffect, useState } from 'react';
import {
    detectPlatform,
    fetchAllReleases,
    orderPlatforms,
    releasesPageUrl,
    type RepoKey,
    type Release,
} from '@/engine/app-downloads/releases';
import { TextLink } from '@/ui';
import styles from './Download.module.css';
import { PlatformCard } from './PlatformCard';

export default function DownloadPage() {
    const [mine] = useState(detectPlatform);
    const [releases, setReleases] = useState<Record<RepoKey, Release | null> | null>(null);

    useEffect(() => {
        let active = true;
        void fetchAllReleases().then((result) => {
            if (active) setReleases(result);
        });
        return () => {
            active = false;
        };
    }, []);

    return (
        <div className={styles.page}>
            <h1 className={styles.heading}>Get the App</h1>
            <p className={styles.intro}>
                Monochrome on your phone and desktop. Sign in to keep your library in sync and switch playback between
                devices.
            </p>
            <div className={styles.grid}>
                {orderPlatforms(mine).map((platform) => (
                    <PlatformCard
                        key={platform.id}
                        platform={platform}
                        release={releases ? releases[platform.repo] : undefined}
                        mine={platform.id === mine}
                    />
                ))}
            </div>
            <p className={styles.footer}>
                Older versions and release notes:{' '}
                <TextLink href={releasesPageUrl('mobile')} external tone="muted">
                    mobile
                </TextLink>{' '}
                ·{' '}
                <TextLink href={releasesPageUrl('desktop')} external tone="muted">
                    desktop
                </TextLink>
            </p>
        </div>
    );
}
