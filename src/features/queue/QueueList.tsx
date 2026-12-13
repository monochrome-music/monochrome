import { type CSSProperties, useEffect, useRef } from 'react';
import { isHardcodedBlockedTrack } from '@/engine/storage/content-blocking';
import { useBlocklistVersion } from '@/features/shared/blocking';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { TrackList, useSortable } from '@/ui';
import styles from './QueuePanel.module.css';
import { QueueRow } from './QueueRow';
import { useQueueWindow } from './useQueueWindow';

export function QueueList() {
    const items = useQueue((state) => state.items);
    const current = useQueue((state) => state.index);
    const playing = usePlayer((state) => state.status === 'playing');
    const served = usePlayer((state) => state.served);
    useBlocklistVersion();
    const list = useRef<HTMLDivElement>(null);
    const { view, virtual, pitch, topSentinel, bottomSentinel } = useQueueWindow(list, items.length, current);
    const shown = items
        .slice(view.start, view.end)
        .map((entry, offset) => ({ ...entry, index: view.start + offset }))
        .filter(({ track }) => !isHardcodedBlockedTrack(track));
    const sortable = useSortable((from, to) => {
        const source = shown[from]?.index;
        const target = shown[to]?.index;
        if (source !== undefined && target !== undefined) useQueue.getState().moveInQueue(source, target);
    });

    useEffect(() => {
        list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    }, [current, pitch]);

    const spacers = {
        '--queue-before': view.start,
        '--queue-after': items.length - view.end,
        ...(pitch > 0 && { '--queue-row': `${pitch}px` }),
    } as CSSProperties;

    return (
        <div ref={list} style={virtual ? spacers : undefined}>
            {virtual && <div ref={topSentinel} className={styles.sentinelBefore} />}
            <TrackList label="Queue" className={styles.list}>
                {shown.map(({ uid, track, index }, position) => (
                    <div key={uid} role="none" className={styles.item} {...sortable.itemProps(position)}>
                        <QueueRow
                            track={track}
                            index={index}
                            current={index === current}
                            playing={playing}
                            served={served}
                            handle={sortable.handleProps(position, shown.length)}
                        />
                    </div>
                ))}
            </TrackList>
            {virtual && <div ref={bottomSentinel} className={styles.sentinelAfter} />}
        </div>
    );
}
