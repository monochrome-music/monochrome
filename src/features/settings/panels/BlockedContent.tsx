import { X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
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
import { Button, confirm, IconButton, Modal } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from './Panels.module.css';

interface Entry {
    id: string;
    title: string;
    meta: string | null;
    unblock: (() => void) | null;
}

const formatDate = (time: number) => new Date(time).toLocaleDateString();

const snapshot = () => JSON.stringify([getBlockedArtists(), getBlockedAlbums(), getBlockedTracks()]);

function useBlocklist() {
    useSyncExternalStore(subscribeBlocklist, snapshot);
    const artists: Entry[] = getBlockedArtists().map((artist) => ({
        id: artist.id,
        title: artist.name ?? `Artist ${artist.id}`,
        meta: artist.hardcoded ? 'Always hidden' : formatDate(artist.blockedAt),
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
    if (!entries.length) return null;
    return (
        <section className={styles.blockedSection}>
            <h4 className={styles.sectionTitle}>
                {title} ({entries.length})
            </h4>
            <ul className={styles.list}>
                {entries.map((entry) => (
                    <li key={entry.id} className={styles.listItem}>
                        <span className={styles.grow}>
                            {entry.title}
                            {entry.meta && <span className={styles.itemMeta}> · {entry.meta}</span>}
                        </span>
                        {entry.unblock && (
                            <IconButton
                                label={`Unblock ${entry.title}`}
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
    const [open, setOpen] = useState(false);
    const { artists, albums, tracks, total } = useBlocklist();

    const clearAll = async () => {
        const ok = await confirm({
            title: 'Unblock everything?',
            description: 'All blocked artists, albums and tracks will show up again.',
            confirmLabel: 'Unblock All',
            danger: true,
        });
        if (ok) clearAllBlocked();
    };

    return (
        <SettingRow
            label="Blocked Content"
            description={`Artists, albums and tracks hidden from recommendations (${total})`}
        >
            <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
                Manage
            </Button>
            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title="Blocked Content"
                size="md"
                footer={
                    <Button variant="danger" disabled={!total} onClick={() => void clearAll()}>
                        Clear All
                    </Button>
                }
            >
                <BlockedList title="Artists" entries={artists} />
                <BlockedList title="Albums" entries={albums} />
                <BlockedList title="Tracks" entries={tracks} />
            </Modal>
        </SettingRow>
    );
}
