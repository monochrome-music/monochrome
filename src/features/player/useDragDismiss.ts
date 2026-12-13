import { type PointerEvent, type RefObject, useRef } from 'react';

const DISMISS_DISTANCE = 96;
const DISMISS_VELOCITY = 0.55;
const PROGRESS_SPAN = 0.32;

interface Drag {
    id: number;
    startX: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
}

export function useDragDismiss(target: RefObject<HTMLElement | null>, onDismiss: () => void) {
    const drag = useRef<Drag | null>(null);
    const dragged = useRef(false);

    const setOffset = (offset: number | null) => {
        const element = target.current;
        if (!element) return;
        element.toggleAttribute('data-dragging', offset !== null);
        if (offset === null) {
            element.style.removeProperty('--np-drag-offset');
            element.style.removeProperty('--np-drag-progress');
            return;
        }
        const progress = Math.min(offset / Math.max(window.innerHeight * PROGRESS_SPAN, 1), 1);
        element.style.setProperty('--np-drag-offset', `${offset}px`);
        element.style.setProperty('--np-drag-progress', progress.toFixed(3));
    };

    const reset = () => {
        drag.current = null;
        setOffset(null);
    };

    const onPointerDown = (event: PointerEvent<HTMLElement>) => {
        drag.current = {
            id: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            lastY: event.clientY,
            lastTime: event.timeStamp,
            velocity: 0,
            moved: false,
        };
        dragged.current = false;
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent<HTMLElement>) => {
        const state = drag.current;
        if (!state || state.id !== event.pointerId) return;
        const deltaY = Math.max(0, event.clientY - state.startY);
        if (!state.moved && Math.abs(event.clientX - state.startX) > deltaY) return reset();
        state.moved = true;
        dragged.current = true;
        event.preventDefault();
        state.velocity = (event.clientY - state.lastY) / Math.max(1, event.timeStamp - state.lastTime);
        state.lastY = event.clientY;
        state.lastTime = event.timeStamp;
        setOffset(deltaY);
    };

    const onPointerEnd = (event: PointerEvent<HTMLElement>) => {
        const state = drag.current;
        if (!state || state.id !== event.pointerId) return;
        const deltaY = Math.max(0, event.clientY - state.startY);
        const dismiss = state.moved && (deltaY > DISMISS_DISTANCE || state.velocity > DISMISS_VELOCITY);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        if (dismiss) {
            drag.current = null;
            onDismiss();
            return;
        }
        reset();
    };

    const onClick = () => {
        if (!dragged.current) onDismiss();
    };

    return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onClick };
}
