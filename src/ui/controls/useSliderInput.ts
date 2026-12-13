import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

interface SliderInput {
    value: number;
    min: number;
    max: number;
    step?: number;
    disabled: boolean;
    onChange?: (value: number) => void;
    onCommit?: (value: number) => void;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function useSliderInput({ value, min, max, step, disabled, onChange, onCommit }: SliderInput) {
    const trackRef = useRef<HTMLDivElement>(null);
    const [dragValue, setDragValue] = useState<number | null>(null);
    const [hoverValue, setHoverValue] = useState<number | null>(null);
    const range = max - min || 1;
    const shown = clamp(dragValue ?? value, min, max);

    const snap = (raw: number) => {
        const snapped = step ? Math.round((raw - min) / step) * step + min : raw;
        return clamp(snapped, min, max);
    };

    const valueAt = (clientX: number) => {
        const rect = trackRef.current?.getBoundingClientRect();
        if (!rect || rect.width === 0) return shown;
        return snap(min + ((clientX - rect.left) / rect.width) * range);
    };

    const set = (next: number, commit: boolean) => {
        onChange?.(next);
        if (commit) onCommit?.(next);
    };

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (disabled || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const next = valueAt(event.clientX);
        setDragValue(next);
        set(next, false);
    };

    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const next = valueAt(event.clientX);
        setHoverValue(next);
        if (dragValue === null) return;
        setDragValue(next);
        set(next, false);
    };

    const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
        if (dragValue === null) return;
        const next = valueAt(event.clientX);
        setDragValue(null);
        set(next, true);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const unit = step ?? range / 100;
        const deltas: Record<string, number> = {
            ArrowRight: unit,
            ArrowUp: unit,
            ArrowLeft: -unit,
            ArrowDown: -unit,
            PageUp: range / 10,
            PageDown: -range / 10,
        };
        let next: number | null = null;
        if (event.key in deltas) next = snap(shown + (deltas[event.key] ?? 0));
        if (event.key === 'Home') next = min;
        if (event.key === 'End') next = max;
        if (next === null) return;
        event.preventDefault();
        set(next, true);
    };

    return {
        trackRef,
        range,
        shown,
        tipValue: dragValue ?? hoverValue,
        scrubbing: dragValue !== null,
        handlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel: () => setDragValue(null),
            onPointerLeave: () => setHoverValue(null),
            onKeyDown,
        },
    };
}
