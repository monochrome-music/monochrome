export function updateSliderValue(slider: HTMLElement | null, value: number, max: number, text: string): void {
    if (!slider) return;
    const state = {
        'aria-valuenow': String(Math.round(value)),
        'aria-valuemax': String(Math.max(1, Math.ceil(max))),
        'aria-valuetext': text,
        'aria-disabled': String(!(max > 0)),
    };
    for (const [attribute, next] of Object.entries(state)) {
        if (slider.getAttribute(attribute) !== next) slider.setAttribute(attribute, next);
    }
}

export function bindSliderKeys(
    slider: HTMLElement,
    step: number,
    onChange: (value: number) => void,
    signal?: AbortSignal
): void {
    slider.addEventListener(
        'keydown',
        (event) => {
            if (
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                slider.getAttribute('aria-disabled') === 'true'
            )
                return;
            const current = Number(slider.getAttribute('aria-valuenow'));
            const maximum = Number(slider.getAttribute('aria-valuemax'));
            const direction = getComputedStyle(slider).direction === 'rtl' ? -1 : 1;
            const positions: Record<string, number> = {
                ArrowLeft: current - step * direction,
                ArrowRight: current + step * direction,
                ArrowDown: current - step,
                ArrowUp: current + step,
                PageDown: current - 10 * step,
                PageUp: current + 10 * step,
                Home: 0,
                End: maximum,
            };
            const next = positions[event.key];
            if (next === undefined) return;
            event.preventDefault();
            const value = Math.max(0, Math.min(maximum, next));
            if (value !== current) onChange(value);
        },
        { signal }
    );
}
