import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import {
    formatSize,
    pickFiles,
    releasesUrl,
    sideloadLinks,
    obtainiumLink,
    versionOf,
    type Platform,
    type Release,
} from '@/engine/app-downloads/releases';
import type { MessageKey } from '@/i18n/keys';
import { ButtonLink } from '@/ui';
import { Badge } from '@/ui/display/Badge';
import styles from './Download.module.css';
import { PlatformIcon } from './PlatformIcon';

const COPY: Record<Platform['id'], { title: string; note: MessageKey }> = {
    android: { title: 'Android', note: 'shared.appDownload.notes.android' },
    ios: { title: 'iPhone & iPad', note: 'shared.appDownload.notes.ios' },
    windows: { title: 'Windows', note: 'shared.appDownload.notes.windows' },
    macos: { title: 'macOS', note: 'shared.appDownload.notes.macos' },
    linux: { title: 'Linux', note: 'shared.appDownload.notes.linux' },
};

interface PlatformCardProps {
    platform: Platform;
    release: Release | null | undefined;
    mine: boolean;
}

function Actions({ platform, release }: { platform: Platform; release: Release | null }) {
    const { files, sourceUrl } = pickFiles(platform, release);
    const { t } = useTranslation();
    if (!files.length) {
        return (
            <ButtonLink href={releasesUrl(platform.repo)} external size="sm">
                {t('shared.appDownload.viewOnGithub')}
            </ButtonLink>
        );
    }
    const sources = sourceUrl ? sideloadLinks(sourceUrl) : null;
    return (
        <>
            {files.map((file, i) => (
                <ButtonLink
                    key={file.url}
                    href={file.url}
                    external
                    size="sm"
                    variant={i === 0 ? 'primary' : 'secondary'}
                    className={clsx(i === 0 && styles.primary)}
                >
                    {file.label}
                    {file.size > 0 && <span className={styles.size}>{formatSize(file.size)}</span>}
                </ButtonLink>
            ))}
            {sources && (
                <div className={styles.sources}>
                    <a href={sources.altstore} className={styles.source}>
                        {t('shared.appDownload.addToAltStore')}
                    </a>
                    <a href={sources.sidestore} className={styles.source}>
                        {t('shared.appDownload.addToSideStore')}
                    </a>
                    <a href={sources.flarestore} className={styles.source}>
                        {t('shared.appDownload.addToFlareStore')}
                    </a>
                </div>
            )}
            {platform.id === 'android' && (
                <div className={styles.sources}>
                    <a href={obtainiumLink(platform.repo)} className={styles.source}>
                        {t('shared.appDownload.addToObtainium')}
                    </a>
                </div>
            )}
        </>
    );
}

export function PlatformCard({ platform, release, mine }: PlatformCardProps) {
    const copy = COPY[platform.id];
    const version = release ? versionOf(release) : '';
    const { t } = useTranslation();
    return (
        <div className={clsx(styles.card, mine && styles.recommended)}>
            <div className={styles.head}>
                <PlatformIcon id={platform.id} className={styles.icon} />
                <div>
                    <h3 className={styles.title}>{copy.title}</h3>
                    {version && <span className={styles.version}>{t('shared.appDownload.version', { version })}</span>}
                </div>
                {mine && (
                    <Badge variant="solid" size="md" className={styles.badge}>
                        {t('shared.appDownload.yourDevice')}
                    </Badge>
                )}
            </div>
            <p className={styles.note}>{t(copy.note)}</p>
            <div className={styles.actions}>
                {release === undefined ? (
                    <span className={styles.loading}>{t('common.state.loading')}</span>
                ) : (
                    <Actions platform={platform} release={release} />
                )}
            </div>
        </div>
    );
}
