import { GripVertical } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { shouldHideTrack } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { OfflineBadge } from '@/features/offline/OfflineBadge';
import { formatTime, yearOf } from '@/lib/format';
import { TrackRow, outsideRow, type SortableHandleProps, type SortableItemProps } from '@/ui';
import { TrackAlbumLink, TrackArtistLinks } from './ArtistLinks';
import { blockReason } from './blocking';
import styles from './ConnectedTrackList.module.css';
import { LikeButton } from './LikeButton';
import { trackTitle } from './paths';
import { TrackQualityBadge } from './QualityBadge';
import { TrackMenu } from './TrackMenu';
import { useCovers } from '@/stores/customCovers';

interface ConnectedTrackRowProps {
    track: Track;
    index: number;
    active: boolean;
    playing: boolean;
    selected: boolean;
    selecting: boolean;
    selection: readonly Track[];
    showAlbum: boolean;
    aside?: ReactNode;
    showCover: boolean;
    numbered: boolean;
    onPlay: (index: number) => void;
    onClickCapture: (index: number, event: MouseEvent) => boolean;
    onCheck: (index: number, event: MouseEvent) => void;
    onLongPress: (index: number) => void;
    onRemove?: (tracks: readonly Track[]) => void;
    sortItem?: SortableItemProps;
    sortHandle?: SortableHandleProps | null;
}

const rowTooltip = (track: Track, blocked: boolean) => {
    if (track.unavailable) return i18n.t('shared.track.unavailable');
    return blocked ? i18n.t('shared.track.blocked', { reason: blockReason(track) }) : undefined;
};

function RowActions({ track, sortHandle }: { track: Track; sortHandle?: SortableHandleProps | null }) {
    const { t } = useTranslation();
    return (
        <>
            {sortHandle !== undefined && (
                <button
                    type="button"
                    className={styles.grip}
                    aria-label={t('shared.track.reorder', { title: track.title })}
                    {...sortHandle}
                >
                    <GripVertical />
                </button>
            )}
            <LikeButton kind="track" item={track} className={styles.like} />
        </>
    );
}

export function ConnectedTrackRow({
    track,
    index,
    active,
    playing,
    selected,
    selecting,
    selection,
    showAlbum,
    aside,
    showCover,
    numbered,
    onPlay,
    onClickCapture,
    onCheck,
    onLongPress,
    onRemove,
    sortItem,
    sortHandle,
}: ConnectedTrackRowProps) {
    const covers = useCovers();
    const blocked = shouldHideTrack(track);
    const unavailable = track.unavailable || blocked;
    const year = yearOf(track.album?.releaseDate);
    const capture = (event: MouseEvent) => {
        if (outsideRow(event) || !onClickCapture(index, event)) return;
        event.preventDefault();
        event.stopPropagation();
    };

    return (
        <div role="none" className={styles.item} {...sortItem} onClickCapture={capture}>
            <TrackRow
                title={trackTitle(track)}
                index={numbered ? index + 1 : undefined}
                cover={showCover ? covers.track(track, 160) : undefined}
                explicit={track.explicit}
                badges={
                    <>
                        <TrackQualityBadge track={track} />
                        <OfflineBadge id={track.id} />
                    </>
                }
                artists={
                    <>
                        <TrackArtistLinks track={track} />
                        {year && <span>• {year}</span>}
                    </>
                }
                album={aside ?? (showAlbum ? <TrackAlbumLink track={track} /> : undefined)}
                duration={!unavailable && track.duration ? formatTime(track.duration) : '--:--'}
                active={active}
                playing={playing}
                selected={selected}
                selecting={selecting}
                onSelect={(event) => onCheck(index, event)}
                onLongPress={() => onLongPress(index)}
                tooltip={rowTooltip(track, blocked)}
                unavailable={unavailable}
                onPlay={() => onPlay(index)}
                actions={<RowActions track={track} sortHandle={sortHandle} />}
                renderMenu={() => (
                    <TrackMenu track={track} selection={selected ? selection : undefined} onRemove={onRemove} />
                )}
            />
        </div>
    );
}
