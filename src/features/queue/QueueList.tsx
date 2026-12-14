import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { QueueEntry } from '@/engine/playback/queue-model';
import { isHardcodedBlockedTrack } from '@/engine/storage/content-blocking';
import type { StreamProbe } from '@/engine/types';
import { useBlocklistVersion } from '@/features/shared/blocking';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { SortableList, TrackList, useSortableItem } from '@/ui';
import styles from './QueuePanel.module.css';
import { QueueRow } from './QueueRow';

interface ShownEntry extends QueueEntry {
    index: number;
}

interface RowState {
    current: number;
    playing: boolean;
    served: StreamProbe | null;
}

function SortableQueueRow({ entry, state }: { entry: ShownEntry; state: RowState }) {
    const { itemProps, handleProps } = useSortableItem(entry.uid);
    return (
        <div role="none" {...itemProps}>
            <QueueRow
                track={entry.track}
                index={entry.index}
                current={entry.index === state.current}
                playing={state.playing}
                served={state.served}
                handle={handleProps}
            />
        </div>
    );
}

export function QueueList() {
    const { t } = useTranslation();
    const items = useQueue((state) => state.items);
    const current = useQueue((state) => state.index);
    const playing = usePlayer((state) => state.status === 'playing');
    const served = usePlayer((state) => state.served);
    useBlocklistVersion();
    const [dragging, setDragging] = useState<number | null>(null);
    const shown: ShownEntry[] = items
        .map((entry, index) => ({ ...entry, index }))
        .filter(({ track }) => !isHardcodedBlockedTrack(track));
    const ids = shown.map(({ uid }) => uid);
    const position = shown.findIndex(({ index }) => index === current);
    const state: RowState = { current, playing, served };

    const renderRow = (at: number) => {
        const entry = shown[at];
        return entry && <SortableQueueRow entry={entry} state={state} />;
    };

    const renderOverlay = (at: number) => {
        const entry = shown[at];
        return (
            entry && (
                <TrackList className={styles.list}>
                    <QueueRow
                        track={entry.track}
                        index={entry.index}
                        current={entry.index === current}
                        playing={playing}
                        served={served}
                        handle={null}
                    />
                </TrackList>
            )
        );
    };

    return (
        <SortableList
            items={ids}
            onReorder={(from, to) => {
                const source = shown[from]?.index;
                const target = shown[to]?.index;
                if (source !== undefined && target !== undefined) useQueue.getState().moveInQueue(source, target);
            }}
            onActiveChange={setDragging}
            renderOverlay={renderOverlay}
            overlayClassName={styles.overlay}
        >
            <TrackList
                label={t('common.nouns.queue')}
                className={styles.list}
                rows={{
                    count: shown.length,
                    render: renderRow,
                    rowKey: (at) => shown[at]?.uid ?? at,
                    pinned: [dragging],
                    reveal: position < 0 ? null : position,
                    estimate: 60,
                }}
            />
        </SortableList>
    );
}
