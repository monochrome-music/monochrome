import clsx from 'clsx';
import type { ReactNode } from 'react';
import type { Track } from '@/engine/types';
import { usePlayer } from '@/stores/player';
import { TrackList, useSortable } from '@/ui';
import { useBlocklistVersion } from './blocking';
import styles from './ConnectedTrackList.module.css';
import { ConnectedTrackRow } from './ConnectedTrackRow';
import { playTracksFrom, type PlaySource } from './playSource';
import { useTrackSelection } from './useTrackSelection';

interface ConnectedTrackListProps {
    tracks: readonly Track[];
    queue?: readonly Track[];
    context?: PlaySource;
    playTrack?: (track: Track) => void;
    showAlbum?: boolean;
    aside?: (index: number) => ReactNode;
    showCover?: boolean;
    numbered?: boolean;
    label?: string;
    onRemove?: (tracks: readonly Track[]) => void;
    onReorder?: (from: number, to: number) => void;
    className?: string;
}

const NONE: readonly Track[] = [];

export function ConnectedTrackList({
    tracks,
    queue = tracks,
    context,
    playTrack,
    showAlbum = false,
    aside,
    showCover = false,
    numbered = !showCover,
    label,
    onRemove,
    onReorder,
    className,
}: ConnectedTrackListProps) {
    const currentId = usePlayer((state) => state.track?.id ?? null);
    const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');
    const selection = useTrackSelection(tracks);
    const sortable = useSortable((from, to) => {
        selection.clear();
        onReorder?.(from, to);
    });
    useBlocklistVersion();

    const play = (index: number) => {
        const track = tracks[index];
        if (!track) return;
        if (track.id === currentId) void usePlayer.getState().togglePlay();
        else if (playTrack) playTrack(track);
        else void playTracksFrom(queue, queue.indexOf(track), context);
    };

    const remove =
        onRemove &&
        ((removed: readonly Track[]) => {
            selection.clear();
            onRemove(removed);
        });

    return (
        <div
            role="none"
            className={clsx(styles.wrapper, sortable.dragging && styles.sorting)}
            onKeyDown={selection.onListKeyDown}
        >
            <TrackList
                showAlbum={showAlbum || aside !== undefined}
                label={label}
                className={clsx(
                    styles.list,
                    aside ? styles.withAside : showAlbum && styles.withAlbum,
                    onReorder && styles.reorderable,
                    className
                )}
            >
                {tracks.map((track, index) => (
                    <ConnectedTrackRow
                        key={`${track.id}-${index}`}
                        track={track}
                        index={index}
                        active={track.id === currentId}
                        playing={track.id === currentId && playing}
                        selected={selection.selected.has(index)}
                        selecting={selection.selected.size > 0}
                        selection={selection.selected.has(index) ? selection.selectedTracks : NONE}
                        showAlbum={showAlbum}
                        aside={aside?.(index)}
                        showCover={showCover}
                        numbered={numbered}
                        onPlay={play}
                        onClickCapture={selection.onRowClickCapture}
                        onCheck={selection.onCheck}
                        onLongPress={selection.onLongPress}
                        onRemove={remove}
                        sortItem={onReorder && sortable.itemProps(index)}
                        sortHandle={onReorder && sortable.handleProps(index, tracks.length)}
                    />
                ))}
            </TrackList>
        </div>
    );
}
