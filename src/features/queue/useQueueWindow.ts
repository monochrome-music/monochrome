import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
    clampWindow,
    growDown,
    growUp,
    initialWindow,
    type QueueWindow,
    rowPitch,
    VIRTUALIZE_THRESHOLD,
    windowAround,
} from './queueWindow';

const ROOT_MARGIN = '200px';

let measuredPitch = 0;

const outside = (window: QueueWindow, index: number) => index < window.start || index >= window.end;

const measureRows = (rows: HTMLElement): number => {
    const first = rows.firstElementChild;
    const last = rows.lastElementChild;
    if (!first || !last) return 0;
    const top = first.getBoundingClientRect();
    return rowPitch(top.top, last.getBoundingClientRect().top, rows.childElementCount, top.height);
};

export function useQueueWindow(list: RefObject<HTMLElement | null>, count: number, current: number) {
    const virtual = count > VIRTUALIZE_THRESHOLD;
    const [state, setState] = useState(() => ({ virtual, current, window: initialWindow(count, current) }));
    const [pitch, setPitch] = useState(measuredPitch);
    const view = clampWindow(state.window, count);
    if (state.virtual !== virtual || (state.current !== current && virtual && outside(view, current))) {
        setState({ virtual, current, window: initialWindow(count, current) });
    } else if (state.current !== current) {
        setState({ ...state, current });
    }
    const topSentinel = useRef<HTMLDivElement>(null);
    const bottomSentinel = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const rows = list.current?.querySelector<HTMLElement>('[role="list"]');
        if (!virtual || !rows) return;
        const measure = () => {
            const next = measureRows(rows);
            if (next <= 0) return;
            measuredPitch = next;
            setPitch(next);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(rows);
        return () => observer.disconnect();
    }, [list, virtual, view.start, view.end]);

    useEffect(() => {
        const scroller = list.current?.parentElement;
        const rows = list.current?.querySelector<HTMLElement>('[role="list"]');
        if (!virtual || !scroller || !rows || pitch <= 0) return;
        let frame = 0;
        const follow = () => {
            const first = rows.firstElementChild;
            if (!first) return;
            const middle = scroller.getBoundingClientRect().top + scroller.clientHeight / 2;
            const index = view.start + Math.floor((middle - first.getBoundingClientRect().top) / pitch);
            setState((previous) => {
                const current = clampWindow(previous.window, count);
                const next = windowAround(current, count, index);
                return next === current ? previous : { ...previous, window: next };
            });
        };
        const onScroll = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(follow);
        };
        scroller.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            cancelAnimationFrame(frame);
            scroller.removeEventListener('scroll', onScroll);
        };
    }, [list, virtual, count, pitch, view.start]);

    useEffect(() => {
        const top = topSentinel.current;
        const bottom = bottomSentinel.current;
        if (!virtual || !top || !bottom) return;
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) continue;
                    const grow = (window: QueueWindow) =>
                        entry.target === top ? growUp(window) : growDown(window, count);
                    setState((previous) => ({ ...previous, window: grow(clampWindow(previous.window, count)) }));
                }
            },
            { root: list.current?.parentElement ?? null, rootMargin: ROOT_MARGIN }
        );
        observer.observe(top);
        observer.observe(bottom);
        return () => observer.disconnect();
    }, [list, virtual, count, view.start, view.end]);

    return { view, virtual, pitch, topSentinel, bottomSentinel };
}
