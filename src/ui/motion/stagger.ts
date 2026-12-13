import { createContext, use, useId, useState } from 'react';

const WINDOW_MS = 400;
const STEP_S = 0.03;
const MAX_STEPS = 12;

interface StaggerGroup {
    claim: (id: string) => number | null;
}

export const createStaggerGroup = (): StaggerGroup => {
    const order = new Map<string, number>();
    let openedAt: number | null = null;
    return {
        claim: (id) => {
            const known = order.get(id);
            if (known !== undefined) return known;
            const now = performance.now();
            openedAt ??= now;
            if (now - openedAt > WINDOW_MS) return null;
            order.set(id, order.size);
            return order.size - 1;
        },
    };
};

export const StaggerContext = createContext<StaggerGroup | null>(null);

const HIDDEN = { opacity: 0, y: 8 };
const SHOWN = { opacity: 1, y: 0 };

export function useStaggerIn() {
    const group = use(StaggerContext);
    const id = useId();
    const [index] = useState(() => group?.claim(id) ?? null);
    return {
        initial: index === null ? false : HIDDEN,
        animate: SHOWN,
        transition: { duration: 0.24, ease: 'easeOut', delay: Math.min(index ?? 0, MAX_STEPS) * STEP_S },
    } as const;
}

export function useStaggerGroup() {
    const [group] = useState(createStaggerGroup);
    return group;
}
