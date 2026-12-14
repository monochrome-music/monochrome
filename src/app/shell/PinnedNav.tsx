import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'wouter';
import type { PinnedItem } from '@/engine/types';
import { coverSrc } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { Cover } from '@/ui';
import styles from './Sidebar.module.css';

function PinnedLink({ item, collapsed }: { item: PinnedItem; collapsed: boolean }) {
    const [location] = useLocation();
    const active = location === item.href;
    const collage = !item.cover && item.type === 'user-playlist' ? item.images.map((image) => coverSrc(image, 80)) : [];
    return (
        <Link
            href={item.href}
            className={clsx(styles.link, active && styles.active)}
            aria-current={active ? 'page' : undefined}
            title={collapsed ? item.name : undefined}
        >
            <span className={clsx(styles.pinnedCover, item.type === 'artist' && styles.pinnedRound)}>
                <Cover
                    src={item.cover ? coverSrc(item.cover, 80) : undefined}
                    collage={collage}
                    round={item.type === 'artist'}
                />
            </span>
            <span className={styles.label}>{item.name}</span>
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
