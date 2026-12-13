import clsx from 'clsx';
import {
    formatSize,
    pickFiles,
    releasesUrl,
    sideloadLinks,
    versionOf,
    type Platform,
    type Release,
} from '@/engine/app-downloads/releases';
import { ButtonLink } from '@/ui';
import { Badge } from '@/ui/display/Badge';
import styles from './Download.module.css';
import { PlatformIcon } from './PlatformIcon';

const COPY: Record<Platform['id'], { title: string; note: string }> = {
    android: { title: 'Android', note: 'Install the APK. You may need to allow installs from your browser.' },
    ios: { title: 'iPhone & iPad', note: 'Unsigned IPA. Sideload it with AltStore, SideStore or a similar tool.' },
    windows: { title: 'Windows', note: 'Windows 10 and 11, 64-bit.' },
    macos: { title: 'macOS', note: 'Macs with Apple Silicon.' },
    linux: { title: 'Linux', note: '64-bit. AppImage runs on most distributions.' },
};

interface PlatformCardProps {
    platform: Platform;
    release: Release | null | undefined;
    mine: boolean;
}

function Actions({ platform, release }: { platform: Platform; release: Release | null }) {
    const { files, sourceUrl } = pickFiles(platform, release);
    if (!files.length) {
        return (
            <ButtonLink href={releasesUrl(platform.repo)} external size="sm">
                View on GitHub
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
                        Add to AltStore
                    </a>
                    <a href={sources.sidestore} className={styles.source}>
                        Add to SideStore
                    </a>
                </div>
            )}
        </>
    );
}

export function PlatformCard({ platform, release, mine }: PlatformCardProps) {
    const copy = COPY[platform.id];
    const version = release ? versionOf(release) : '';
    return (
        <div className={clsx(styles.card, mine && styles.recommended)}>
            <div className={styles.head}>
                <PlatformIcon id={platform.id} className={styles.icon} />
                <div>
                    <h3 className={styles.title}>{copy.title}</h3>
                    {version && <span className={styles.version}>v{version}</span>}
                </div>
                {mine && (
                    <Badge variant="solid" size="md" className={styles.badge}>
                        Your device
                    </Badge>
                )}
            </div>
            <p className={styles.note}>{copy.note}</p>
            <div className={styles.actions}>
                {release === undefined ? (
                    <span className={styles.loading}>Loading…</span>
                ) : (
                    <Actions platform={platform} release={release} />
                )}
            </div>
        </div>
    );
}
