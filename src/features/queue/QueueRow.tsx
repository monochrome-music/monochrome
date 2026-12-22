import { GripVertical, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { shouldHideTrack } from '@/engine/storage/content-blocking';
import type { StreamProbe, Track } from '@/engine/types';
import { LikeButton, QualityBadge, TrackArtistLinks, TrackQualityBadge, TrackMenu } from '@/features/shared';
import { blockReason } from '@/features/shared/blocking';
import { formatTime } from '@/lib/format';
import { hapticSuccess } from '@/lib/haptics';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { TrackRow, type SortableHandleProps } from '@/ui';
import styles from './QueuePanel.module.css';
import { useCovers } from '@/stores/customCovers';

interface QueueRowProps {
    track: Track;
    index: number;
    current: boolean;
    playing: boolean;
    served: StreamProbe | null;
    handle: SortableHandleProps | null;
}

const remove = (index: number) => void useQueue.getState().removeFromQueue(index);

const rowDuration = (track: Track, blocked: boolean): string => {
    if (blocked) return '--:--';
    return track.duration ? formatTime(track.duration) : '';
};

const play = (index: number, current: boolean) => {
    if (current) void usePlayer.getState().togglePlay();
    else void useQueue.getState().playAt(index);
};

export function QueueRow({ track, index, current, playing, served, handle }: QueueRowProps) {
    const covers = useCovers();
    const { t } = useTranslation();
    const blocked = shouldHideTrack(track);
    return (
        <TrackRow
            title={track.title}
            cover={covers.track(track, 160)}
            explicit={track.explicit}
            badges={current && served ? <QualityBadge served={served} /> : <TrackQualityBadge track={track} />}
            artists={<TrackArtistLinks track={track} />}
            duration={rowDuration(track, blocked)}
            active={current}
            playing={current && playing}
            unavailable={track.unavailable || blocked}
            tooltip={blocked ? t('player.queue.blocked', { reason: blockReason(track) }) : undefined}
            onPlay={() => play(index, current)}
            className={styles.row}
            leading={
                <button
                    type="button"
                    className={styles.grip}
                    aria-label={t('player.queue.reorder', { title: track.title })}
                    {...handle}
                >
                    <GripVertical />
                </button>
            }
            actions={
                <>
                    <LikeButton kind="track" item={track} className={styles.like} onToggle={hapticSuccess} />
                    <button
                        type="button"
                        className={styles.remove}
                        aria-label={t('player.queue.remove', { title: track.title })}
                        onClick={() => remove(index)}
                    >
                        <Trash2 />
                    </button>
                </>
            }
            menuButton={false}
            renderMenu={() => <TrackMenu track={track} onRemove={() => remove(index)} />}
        />
    );
}
