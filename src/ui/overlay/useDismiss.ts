import { useEffect, useEffectEvent } from 'react';

export function useDismiss(floating: Element | null, anchor: Element | null, active: boolean, onDismiss: () => void) {
    const dismiss = useEffectEvent(onDismiss);

    useEffect(() => {
        if (!active) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (floating?.contains(target) || anchor?.contains(target)) return;
            dismiss();
        };
        document.addEventListener('pointerdown', onPointerDown, true);
        return () => document.removeEventListener('pointerdown', onPointerDown, true);
    }, [active, floating, anchor]);
}
