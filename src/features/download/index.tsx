import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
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
    const { t } = useTranslation();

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
            <h1 className={styles.heading}>{t('shared.appDownload.title')}</h1>
            <p className={styles.intro}>{t('shared.appDownload.intro')}</p>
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
                <Trans
                    i18nKey="shared.appDownload.olderVersions"
                    components={{
                        mobile: <TextLink href={releasesPageUrl('mobile')} external tone="muted" children={null} />,
                        desktop: <TextLink href={releasesPageUrl('desktop')} external tone="muted" children={null} />,
                    }}
                />
            </p>
        </div>
    );
}
