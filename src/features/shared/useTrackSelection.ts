import { useEffect, useId, type KeyboardEvent, type MouseEvent } from 'react';
import type { Track } from '@/engine/types';
import { hapticMedium } from '@/lib/haptics';
import {
    addRange,
    clearSelection,
    EMPTY_SELECTION,
    releaseSelection,
    selectedTracksOf,
    toggleIndex,
    useSelection,
} from './selection';

interface TrackSelection {
    selected: ReadonlySet<number>;
    selectedTracks: readonly Track[];
    onRowClickCapture: (index: number, event: MouseEvent) => boolean;
    onCheck: (index: number, event: MouseEvent) => void;
    onLongPress: (index: number) => void;
    onListKeyDown: (event: KeyboardEvent) => void;
    clear: () => void;
}

const isInteractive = (target: EventTarget) => target instanceof Element && target.closest('a, button, input') !== null;

export function useTrackSelection(tracks: readonly Track[]): TrackSelection {
    const owner = useId();
    const mine = useSelection((state) => state.owner === owner && state.tracks === tracks);
    const selected = useSelection((state) => (mine ? state.selected : EMPTY_SELECTION));
    const anchor = useSelection((state) => (mine ? state.anchor : null));

    useEffect(() => () => releaseSelection(owner), [owner]);
    useEffect(() => {
        const state = useSelection.getState();
        if (state.owner === owner && state.tracks !== tracks) clearSelection();
    }, [owner, tracks]);

    const update = (next: ReadonlySet<number>, nextAnchor: number | null) => {
        if (next.size) useSelection.setState({ owner, tracks, selected: next, anchor: nextAnchor });
        else clearSelection();
    };

    const toggle = (index: number) => update(toggleIndex(selected, index), index);
    const range = (index: number) => {
        const from = anchor ?? index;
        update(addRange(selected, from, index), from);
    };

    const onRowClickCapture = (index: number, event: MouseEvent) => {
        if (isInteractive(event.target)) return false;
        if (event.shiftKey && selected.size) range(index);
        else if (event.ctrlKey || event.metaKey || selected.size) toggle(index);
        else return false;
        return true;
    };

    const onListKeyDown = (event: KeyboardEvent) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
            event.preventDefault();
            update(new Set(tracks.map((_, index) => index)), null);
        } else if (event.key === 'Escape' && selected.size) {
            event.stopPropagation();
            clearSelection();
        }
    };

    return {
        selected,
        selectedTracks: selectedTracksOf(tracks, selected),
        onRowClickCapture,
        onCheck: (index, event) => (event.shiftKey ? range(index) : toggle(index)),
        onLongPress: (index) => {
            hapticMedium();
            toggle(index);
        },
        onListKeyDown,
        clear: clearSelection,
    };
}
