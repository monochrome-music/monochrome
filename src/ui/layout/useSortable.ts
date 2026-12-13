import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';

export interface SortableItemProps {
    'data-sort-index': number;
}

export interface SortableHandleProps {
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

interface Sortable {
    dragging: boolean;
    itemProps: (index: number) => SortableItemProps;
    handleProps: (index: number, count: number) => SortableHandleProps;
}

interface Session {
    from: number;
    over: number;
    list: HTMLElement;
    scroller: HTMLElement | null;
    items: HTMLElement[];
    tops: number[];
    heights: number[];
    startY: number;
    clientY: number;
    frame: number;
    settling: boolean;
}

const SHIFT = 'transform 240ms cubic-bezier(0.2, 0, 0, 1)';
const SETTLE = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
const EDGE = 56;

const scrollParent = (element: HTMLElement): HTMLElement | null => {
    for (let node = element.parentElement; node; node = node.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
    }
    return null;
};

const localY = (session: Session, clientY: number) => clientY - session.list.getBoundingClientRect().top;

const slotOffset = (session: Session, target: number) => {
    const { from, tops, heights } = session;
    const top = tops[target] ?? 0;
    const height = heights[target] ?? 0;
    return target > from ? top + height - (heights[from] ?? 0) - (tops[from] ?? 0) : top - (tops[from] ?? 0);
};

const stepOf = (session: Session) => {
    const { from, tops, items } = session;
    const next = tops[from + 1];
    const prev = tops[from - 1];
    const own = tops[from] ?? 0;
    if (next !== undefined) return next - own;
    if (prev !== undefined) return own - prev;
    return items[from]?.offsetHeight ?? 0;
};

const reset = (items: HTMLElement[]) => {
    for (const item of items) {
        item.style.transform = '';
        item.style.transition = '';
        item.style.position = '';
        item.style.zIndex = '';
        delete item.dataset.dragging;
    }
};

const layout = (active: Session) => {
    const { from, tops, heights, items } = active;
    const offset = localY(active, active.clientY) - active.startY;
    const center = (tops[from] ?? 0) + (heights[from] ?? 0) / 2 + offset;
    let over = from;
    while (over + 1 < items.length && center > (tops[over + 1] ?? 0) + (heights[over + 1] ?? 0) / 2) over++;
    while (over - 1 >= 0 && center < (tops[over - 1] ?? 0) + (heights[over - 1] ?? 0) / 2) over--;
    active.over = over;
    const step = stepOf(active);
    items.forEach((item, index) => {
        if (index === from) {
            item.style.transform = `translate3d(0, ${offset}px, 0)`;
            return;
        }
        const shift = from < index && index <= over ? -step : over <= index && index < from ? step : 0;
        item.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
    });
};

const startSession = (item: HTMLElement, list: HTMLElement, index: number, clientY: number): Session => {
    const items = [...list.querySelectorAll<HTMLElement>(':scope > [data-sort-index]')].sort(
        (a, b) => Number(a.dataset.sortIndex) - Number(b.dataset.sortIndex)
    );
    const origin = list.getBoundingClientRect().top;
    const rects = items.map((element) => element.getBoundingClientRect());
    items.forEach((element, position) => {
        element.style.transition = position === index ? 'none' : SHIFT;
    });
    item.dataset.dragging = '';
    item.style.position = 'relative';
    item.style.zIndex = '2';
    return {
        from: index,
        over: index,
        list,
        scroller: scrollParent(list),
        items,
        tops: rects.map((rect) => rect.top - origin),
        heights: rects.map((rect) => rect.height),
        startY: clientY - origin,
        clientY,
        frame: 0,
        settling: false,
    };
};

const edgeSpeed = (scroller: HTMLElement, clientY: number) => {
    const rect = scroller.getBoundingClientRect();
    const top = clientY - rect.top;
    const bottom = rect.bottom - clientY;
    if (top < EDGE) return -Math.ceil((EDGE - top) / 4);
    if (bottom < EDGE) return Math.ceil((EDGE - bottom) / 4);
    return 0;
};

export function useSortable(onReorder: (from: number, to: number) => void): Sortable {
    const [dragging, setDragging] = useState(false);
    const session = useRef<Session | null>(null);

    useEffect(
        () => () => {
            const active = session.current;
            if (!active) return;
            cancelAnimationFrame(active.frame);
            reset(active.items);
        },
        []
    );

    const autoscroll = () => {
        const active = session.current;
        if (!active || active.settling) return;
        const speed = active.scroller ? edgeSpeed(active.scroller, active.clientY) : 0;
        if (active.scroller && speed) {
            active.scroller.scrollTop += speed;
            layout(active);
        }
        active.frame = requestAnimationFrame(autoscroll);
    };

    const finish = (commit: boolean) => {
        const active = session.current;
        if (!active || active.settling) return;
        active.settling = true;
        cancelAnimationFrame(active.frame);
        const { from, over, items } = active;
        const dragged = items[from];
        const target = commit ? over : from;
        if (!commit) reset(items.filter((_, index) => index !== from));
        if (dragged) {
            dragged.style.transition = SETTLE;
            dragged.style.transform = `translate3d(0, ${slotOffset(active, target)}px, 0)`;
        }
        window.setTimeout(() => {
            flushSync(() => {
                reset(items);
                if (target !== from) onReorder(from, target);
                session.current = null;
                setDragging(false);
            });
        }, 200);
    };

    const itemProps = (index: number): SortableItemProps => ({ 'data-sort-index': index });

    const handleProps = (index: number, count: number): SortableHandleProps => ({
        onPointerDown: (event) => {
            if (event.button !== 0 || session.current) return;
            const item = event.currentTarget.closest<HTMLElement>('[data-sort-index]');
            const list = item?.parentElement;
            if (!item || !list) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            const active = startSession(item, list, index, event.clientY);
            session.current = active;
            active.frame = requestAnimationFrame(autoscroll);
            setDragging(true);
        },
        onPointerMove: (event) => {
            const active = session.current;
            if (!active || active.settling) return;
            active.clientY = event.clientY;
            layout(active);
        },
        onPointerUp: () => finish(true),
        onPointerCancel: () => finish(false),
        onKeyDown: (event) => {
            const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
            const target = index + step;
            if (!step || !event.altKey || target < 0 || target >= count) return;
            event.preventDefault();
            onReorder(index, target);
        },
    });

    return { dragging, itemProps, handleProps };
}
