import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'wouter';
import type { PinnedItem } from '@/engine/types';
import { SharedMark } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { Cover } from '@/ui';
import styles from './Sidebar.module.css';
import { useCovers } from '@/stores/customCovers';

function PinnedLink({ item, collapsed }: { item: PinnedItem; collapsed: boolean }) {
    const covers = useCovers();
    const [location] = useLocation();
    const active = location === item.href;
    const collage =
        !item.cover && item.type === 'user-playlist' ? item.images.map((image) => covers.cover(image, 80)) : [];
    return (
        <Link
            href={item.href}
            className={clsx(styles.link, active && styles.active)}
            aria-current={active ? 'page' : undefined}
            title={collapsed ? item.name : undefined}
        >
            <span className={clsx(styles.pinnedCover, item.type === 'artist' && styles.pinnedRound)}>
                <Cover
                    src={item.type === 'album' ? covers.album(item, 80) : covers.cover(item.cover, 80)}
                    collage={collage}
                    round={item.type === 'artist'}
                />
            </span>
            <span className={styles.label}>
                {item.type === 'user-playlist' && <SharedMark playlistId={item.id} />}
                {item.name}
            </span>
        </Link>
    );
}

export function PinnedNav({ collapsed }: { collapsed: boolean }) {
    const { t } = useTranslation();
    const pinned = useLibrary((state) => state.pinned);
    if (!pinned.length) return null;
    return (
        <nav className={styles.pinned} aria-label={t('shell.sidebar.pinned')}>
            <h4 className={styles.pinnedHeader}>{t('shell.sidebar.pinned')}</h4>
            <ul className={styles.list}>
                {pinned.map((item) => (
                    <li key={`${item.type}:${item.id}`}>
                        <PinnedLink item={item} collapsed={collapsed} />
                    </li>
                ))}
            </ul>
        </nav>
    );
}
