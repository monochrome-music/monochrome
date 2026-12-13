import { type RefObject, useEffect, useState } from 'react';
import { IDLE_HOLD_ATTRIBUTE, watchIdle } from './idle';

const menuOpen = () => !!document.querySelector('[role="menu"]');

export function useIdle(root: RefObject<HTMLElement | null>): boolean {
    const [idle, setIdle] = useState(false);

    useEffect(() => {
        const element = root.current;
        if (!element) return;
        const focused = () => !!element.querySelector(`[${IDLE_HOLD_ATTRIBUTE}] :focus-visible`);
        const stop = watchIdle(element, { onChange: setIdle, hold: () => menuOpen() || focused() });
        return () => {
            stop();
            setIdle(false);
        };
    }, [root]);

    return idle;
}
