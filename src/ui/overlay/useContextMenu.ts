import { useState, type MouseEvent } from 'react';
import type { Point } from './useAnchoredPosition';

export function useContextMenu() {
    const [point, setPoint] = useState<Point | null>(null);

    const onContextMenu = (event: MouseEvent) => {
        event.preventDefault();
        setPoint({ x: event.clientX, y: event.clientY });
    };

    return { onContextMenu, openAt: setPoint, close: () => setPoint(null), point, open: point !== null };
}

export type ContextMenuState = ReturnType<typeof useContextMenu>;
