import { Download, Heart, ListMusic, ListPlus, Radio, Trash2 } from 'lucide-react';
import { useLayout } from '@/app/layoutStore';
import { downloadTracks, likeTracks, openAddToPlaylist } from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { confirm, EmptyState, IconButton, PanelHeader } from '@/ui';
import styles from './QueuePanel.module.css';
import { QueueList } from './QueueList';

const clearQueue = async () => {
    const ok = await confirm({ title: 'Clear queue?', confirmLabel: 'Clear', danger: true });
    if (ok) useQueue.getState().clearQueue();
};

function RadioToggle() {
    const radio = usePlayer((state) => state.radio);
    return (
        <IconButton
            label={radio ? 'Stop Infinite Radio' : 'Start Infinite Radio'}
            icon={<Radio />}
            size="sm"
            active={radio}
            aria-pressed={radio}
            onClick={() => {
                const player = usePlayer.getState();
                if (radio) player.disableRadio();
                else void player.enableRadio();
            }}
        />
    );
}

export function QueuePanel() {
    const items = useQueue((state) => state.items);
    const tracks = items.map((item) => item.track);
    const empty = items.length === 0;
    return (
        <>
            <PanelHeader
                title={empty ? 'Queue' : `Queue · ${items.length}`}
                onClose={() => useLayout.getState().closeSidePanel()}
                actions={
                    <>
                        <RadioToggle />
                        {!empty && (
                            <>
                                <IconButton
                                    label="Download queue"
                                    icon={<Download />}
                                    size="sm"
                                    onClick={() => downloadTracks(tracks)}
                                />
                                <IconButton
                                    label="Like all"
                                    icon={<Heart />}
                                    size="sm"
                                    onClick={() => likeTracks(tracks)}
                                />
                                <IconButton
                                    label="Add queue to playlist"
                                    icon={<ListPlus />}
                                    size="sm"
                                    onClick={() => openAddToPlaylist(tracks)}
                                />
                                <IconButton label="Clear queue" icon={<Trash2 />} size="sm" onClick={clearQueue} />
                            </>
                        )}
                    </>
                }
            />
            <div className={styles.scroll}>
                {empty ? <EmptyState compact icon={<ListMusic />} title="Queue is empty." /> : <QueueList />}
            </div>
        </>
    );
}
