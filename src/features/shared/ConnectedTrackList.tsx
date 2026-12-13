import clsx from 'clsx';
import { useMemo, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import type { Track } from '@/engine/types';
import { usePlayer } from '@/stores/player';
import { occurrenceKeys, SortableList, TrackList, useSortableItem } from '@/ui';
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
    columns?: 1 | 2;
    className?: string;
}

type RowProps = ComponentProps<typeof ConnectedTrackRow>;

const NONE: readonly Track[] = [];

function SortableTrackRow({ id, ...props }: RowProps & { id: string }) {
    const { itemProps, handleProps } = useSortableItem(id);
    return <ConnectedTrackRow {...props} sortItem={itemProps} sortHandle={handleProps} />;
}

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
    columns = 1,
    className,
}: ConnectedTrackListProps) {
    const currentId = usePlayer((state) => state.track?.id ?? null);
    const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');
    const selection = useTrackSelection(tracks);
    const keys = useMemo(() => occurrenceKeys(tracks, (track) => track.id), [tracks]);
    const [dragging, setDragging] = useState<number | null>(null);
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

    const listClass = clsx(
        styles.list,
        aside ? styles.withAside : showAlbum && styles.withAlbum,
        onReorder && styles.reorderable,
        columns === 2 && styles.twoColumns,
        className
    );

    const rowProps = (track: Track, index: number): RowProps => ({
        track,
        index,
        active: track.id === currentId,
        playing: track.id === currentId && playing,
        selected: selection.selected.has(index),
        selecting: selection.selected.size > 0,
        selection: selection.selected.has(index) ? selection.selectedTracks : NONE,
        showAlbum,
        aside: aside?.(index),
        showCover,
        numbered,
        onPlay: play,
        onClickCapture: selection.onRowClickCapture,
        onCheck: selection.onCheck,
        onLongPress: selection.onLongPress,
        onRemove: remove,
    });

    const renderRow = (index: number) => {
        const track = tracks[index];
        const id = keys[index];
        if (!track || id === undefined) return null;
        return onReorder ? (
            <SortableTrackRow id={id} {...rowProps(track, index)} />
        ) : (
            <ConnectedTrackRow {...rowProps(track, index)} />
        );
    };

    const renderOverlay = (index: number) => {
        const track = tracks[index];
        return (
            track && (
                <TrackList showAlbum={showAlbum || aside !== undefined} className={listClass}>
                    <ConnectedTrackRow {...rowProps(track, index)} sortHandle={null} />
                </TrackList>
            )
        );
    };

    const list = (
        <TrackList
            showAlbum={showAlbum || aside !== undefined}
            label={label}
            className={listClass}
            rows={{
                count: tracks.length,
                render: renderRow,
                rowKey: (index) => keys[index] ?? index,
                pinned: [dragging],
            }}
        />
    );

    return (
        <div
            role="none"
            className={clsx(styles.wrapper, dragging !== null && styles.sorting)}
            style={columns === 2 ? ({ '--column-rows': Math.ceil(tracks.length / 2) } as CSSProperties) : undefined}
            onKeyDown={selection.onListKeyDown}
        >
            {onReorder ? (
                <SortableList
                    items={keys}
                    onReorder={(from, to) => {
                        selection.clear();
                        onReorder(from, to);
                    }}
                    onActiveChange={setDragging}
                    renderOverlay={renderOverlay}
                    overlayClassName={styles.overlay}
                >
                    {list}
                </SortableList>
            ) : (
                list
            )}
        </div>
    );
}
