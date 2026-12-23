import { Download, Heart, ListMusic, ListPlus, Radio, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLayout } from '@/app/layoutStore';
import { downloadTracks, likeTracks, openAddToPlaylist } from '@/features/shared';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { confirm, EmptyState, IconButton, PanelHeader } from '@/ui';
import styles from './QueuePanel.module.css';
import { QueueList } from './QueueList';

const clearQueue = async () => {
    const ok = await confirm({
        title: i18n.t('player.queue.clearConfirm'),
        confirmLabel: i18n.t('player.queue.clearConfirmLabel'),
        danger: true,
    });
    if (ok) useQueue.getState().clearQueue();
};

function RadioToggle() {
    const { t } = useTranslation();
    const radio = usePlayer((state) => state.radio);
    return (
        <IconButton
            label={radio ? t('player.queue.stopRadio') : t('player.queue.startRadio')}
            icon={<Radio />}
            size="sm"
            active={radio}
            aria-pressed={radio}
            onClick={() => {
                const player = usePlayer.getState();
                if (radio) player.disableRadio();
                else void player.enableRadio(player.track ? [player.track] : []);
            }}
        />
    );
}

export function QueuePanel() {
    const { t } = useTranslation();
    const items = useQueue((state) => state.items);
    const tracks = items.map((item) => item.track);
    const empty = items.length === 0;
    return (
        <>
            <PanelHeader
                title={
                    empty
                        ? t('common.nouns.queue')
                        : t('player.queue.titleWithCount', { total: formatNumber(items.length) })
                }
                onClose={() => useLayout.getState().closeSidePanel()}
                actions={
                    <>
                        <RadioToggle />
                        {!empty && (
                            <>
                                <IconButton
                                    label={t('player.queue.download')}
                                    icon={<Download />}
                                    size="sm"
                                    onClick={() => downloadTracks(tracks)}
                                />
                                <IconButton
                                    label={t('player.queue.likeAll')}
                                    icon={<Heart />}
                                    size="sm"
                                    onClick={() => likeTracks(tracks)}
                                />
                                <IconButton
                                    label={t('player.queue.addToPlaylist')}
                                    icon={<ListPlus />}
                                    size="sm"
                                    onClick={() => openAddToPlaylist(tracks)}
                                />
                                <IconButton
                                    label={t('player.queue.clear')}
                                    icon={<Trash2 />}
                                    size="sm"
                                    onClick={clearQueue}
                                />
                            </>
                        )}
                    </>
                }
            />
            <div className={styles.scroll}>
                {empty ? <EmptyState compact icon={<ListMusic />} title={t('player.queue.empty')} /> : <QueueList />}
            </div>
        </>
    );
}
