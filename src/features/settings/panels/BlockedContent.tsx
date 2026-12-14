import { X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
    clearAllBlocked,
    getBlockedAlbums,
    getBlockedArtists,
    getBlockedTracks,
    subscribeBlocklist,
    totalBlockedCount,
    unblockAlbum,
    unblockArtist,
    unblockTrack,
} from '@/engine/storage/content-blocking';
import { i18n } from '@/i18n';
import { formatDate } from '@/i18n/format';
import { Button, confirm, IconButton, Modal } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from './Panels.module.css';

interface Entry {
    id: string;
    title: string;
    meta: string | null;
    unblock: (() => void) | null;
}

const snapshot = () => JSON.stringify([getBlockedArtists(), getBlockedAlbums(), getBlockedTracks()]);

function useBlocklist() {
    useSyncExternalStore(subscribeBlocklist, snapshot);
    const artists: Entry[] = getBlockedArtists().map((artist) => ({
        id: artist.id,
        title: artist.name ?? i18n.t('settings.system.blockedContent.unknownArtist', { id: artist.id }),
        meta: artist.hardcoded ? i18n.t('settings.system.blockedContent.alwaysHidden') : formatDate(artist.blockedAt),
        unblock: artist.hardcoded ? null : () => unblockArtist(artist.id),
    }));
    const albums: Entry[] = getBlockedAlbums().map((album) => ({
        id: album.id,
        title: album.title,
        meta: album.artist,
        unblock: () => unblockAlbum(album.id),
    }));
    const tracks: Entry[] = getBlockedTracks().map((track) => ({
        id: track.id,
        title: track.title,
        meta: track.artist,
        unblock: () => unblockTrack(track.id),
    }));
    return { artists, albums, tracks, total: totalBlockedCount() };
}

function BlockedList({ title, entries }: { title: string; entries: Entry[] }) {
    const { t } = useTranslation();
    if (!entries.length) return null;
    return (
        <section className={styles.blockedSection}>
            <h4 className={styles.sectionTitle}>{title}</h4>
            <ul className={styles.list}>
                {entries.map((entry) => (
                    <li key={entry.id} className={styles.listItem}>
                        <span className={styles.grow}>
                            {entry.title}
                            {entry.meta && (
                                <span className={styles.itemMeta}>
                                    {t('settings.format.metaSuffix', { meta: entry.meta })}
                                </span>
                            )}
                        </span>
                        {entry.unblock && (
                            <IconButton
                                label={t('settings.system.blockedContent.unblock', { name: entry.title })}
                                icon={<X />}
                                size="sm"
                                onClick={entry.unblock}
                            />
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

export function BlockedContentRow() {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const { artists, albums, tracks, total } = useBlocklist();

    const clearAll = async () => {
        const ok = await confirm({
            title: t('settings.system.blockedContent.clearConfirm.title'),
            description: t('settings.system.blockedContent.clearConfirm.description'),
            confirmLabel: t('settings.system.blockedContent.clearConfirm.confirm'),
            danger: true,
        });
        if (ok) clearAllBlocked();
    };

    return (
        <SettingRow
            label={t('settings.system.blockedContent.label')}
            description={t('settings.system.blockedContent.summary', { count: total })}
        >
            <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
                {t('settings.system.blockedContent.manage')}
            </Button>
            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title={t('settings.system.blockedContent.label')}
                size="md"
                footer={
                    <Button variant="danger" disabled={!total} onClick={() => void clearAll()}>
                        {t('settings.system.blockedContent.clearAll')}
                    </Button>
                }
            >
                <BlockedList
                    title={t('settings.system.blockedContent.artists', { count: artists.length })}
                    entries={artists}
                />
                <BlockedList
                    title={t('settings.system.blockedContent.albums', { count: albums.length })}
                    entries={albums}
                />
                <BlockedList
                    title={t('settings.system.blockedContent.tracks', { count: tracks.length })}
                    entries={tracks}
                />
            </Modal>
        </SettingRow>
    );
}
