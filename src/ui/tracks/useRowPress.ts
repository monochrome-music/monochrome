import { useRef, type MouseEvent, type TouchEvent } from 'react';
import type { Anchor } from '../overlay/useAnchoredPosition';

const LONG_PRESS_MS = 500;

export const isInteractive = (target: EventTarget) =>
    target instanceof Element && target.closest('a, button, input') !== null;

export const outsideRow = (event: { target: EventTarget; currentTarget: EventTarget }) =>
    !(event.currentTarget instanceof Node && event.target instanceof Node && event.currentTarget.contains(event.target));

interface RowPressOptions {
    disabled: boolean;
    hasMenu: boolean;
    onLongPress?: () => void;
    openMenu: (anchor: Anchor) => void;
}

export function useRowPress({ disabled, hasMenu, onLongPress, openMenu }: RowPressOptions) {
    const press = useRef<{ timer: number | null; fired: boolean }>({ timer: null, fired: false });

    const cancelPress = () => {
        if (press.current.timer !== null) window.clearTimeout(press.current.timer);
        press.current.timer = null;
    };
    const longPress = (x: number, y: number) => {
        cancelPress();
        press.current.fired = true;
        onLongPress?.();
        if (hasMenu) openMenu({ x, y });
    };
    const onTouchStart = (event: TouchEvent<HTMLElement>) => {
        const touch = event.touches[0];
        press.current.fired = false;
        cancelPress();
        if (disabled || !touch || event.touches.length > 1 || isInteractive(event.target) || outsideRow(event)) return;
        const { clientX, clientY } = touch;
        press.current.timer = window.setTimeout(() => longPress(clientX, clientY), LONG_PRESS_MS);
    };
    const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
        cancelPress();
        if (!press.current.fired) return;
        press.current.fired = false;
        event.preventDefault();
    };
    const onContextMenu = (event: MouseEvent<HTMLElement>) => {
        if (outsideRow(event)) return;
        if (press.current.timer !== null) {
            event.preventDefault();
            longPress(event.clientX, event.clientY);
            return;
        }
        if (press.current.fired) {
            event.preventDefault();
            return;
        }
        if (!hasMenu) return;
        event.preventDefault();
        openMenu({ x: event.clientX, y: event.clientY });
    };

    return { onTouchStart, onTouchMove: cancelPress, onTouchEnd, onTouchCancel: cancelPress, onContextMenu };
}
