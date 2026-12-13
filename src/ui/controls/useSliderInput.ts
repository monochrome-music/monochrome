import type { Slider as BaseSlider } from '@base-ui/react/slider';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

interface SliderInput {
    value: number;
    min: number;
    max: number;
    step?: number;
    onChange?: (value: number) => void;
    onCommit?: (value: number) => void;
}

const FINE_STEPS = 10_000;
const KEY_STEPS = 100;
const PAGE_STEPS = 10;
const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function useSliderInput({ value, min, max, step, onChange, onCommit }: SliderInput) {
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

    const onValueChange = (next: number | readonly number[], details: BaseSlider.Root.ChangeEventDetails) => {
        if (typeof next !== 'number') return;
        if (details.reason !== 'keyboard') setDragValue(next);
        onChange?.(next);
    };

    const onValueCommitted = (next: number | readonly number[]) => {
        if (typeof next !== 'number') return;
        setDragValue(null);
        onCommit?.(next);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        const direction = ARROWS[event.key];
        if (step !== undefined || direction === undefined || event.shiftKey) return;
        event.preventDefault();
        event.stopPropagation();
        const next = clamp(shown + (direction * range) / KEY_STEPS, min, max);
        onChange?.(next);
        onCommit?.(next);
    };

    return {
        trackRef,
        range,
        shown,
        tipValue: dragValue ?? hoverValue,
        scrubbing: dragValue !== null,
        rootProps: {
            value: shown,
            min,
            max,
            step: step ?? range / FINE_STEPS,
            largeStep: range / PAGE_STEPS,
            onValueChange,
            onValueCommitted,
        },
        controlProps: {
            onPointerMove: (event: PointerEvent<HTMLDivElement>) => setHoverValue(valueAt(event.clientX)),
            onPointerLeave: () => setHoverValue(null),
        },
        thumbProps: { onKeyDown },
    };
}
