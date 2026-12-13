import { useEffect, useEffectEvent } from 'react';

interface Layer {
    close: () => void;
}

const stack: Layer[] = [];

export const hasOpenLayers = (): boolean => stack.length > 0;

export const closeAllLayers = (): void => {
    for (const layer of [...stack].reverse()) layer.close();
};

export function useLayer(active: boolean, onEscape: () => void) {
    const escape = useEffectEvent(onEscape);

    useEffect(() => {
        if (!active) return;
        const layer: Layer = { close: () => escape() };
        stack.push(layer);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented || stack.at(-1) !== layer) return;
            event.preventDefault();
            event.stopPropagation();
            escape();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            stack.splice(stack.indexOf(layer), 1);
        };
    }, [active]);
}
