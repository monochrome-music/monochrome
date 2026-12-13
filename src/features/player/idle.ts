export const IDLE_DELAY_MS = 3000;
export const IDLE_HOLD_ATTRIBUTE = 'data-idle-hold';

const ACTIVITY = ['mousemove', 'pointerdown', 'touchstart', 'wheel'] as const;

interface IdleOptions {
    delay?: number;
    onChange: (idle: boolean) => void;
    hold?: () => boolean;
}

const insideHold = (target: EventTarget | null): boolean =>
    target instanceof Element && !!target.closest(`[${IDLE_HOLD_ATTRIBUTE}]`);

export const watchIdle = (
    root: HTMLElement,
    { delay = IDLE_DELAY_MS, onChange, hold = () => false }: IdleOptions
): (() => void) => {
    let idle = false;
    let hovering = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(expire, delay);
    };
    const expire = () => {
        if (hovering || hold()) return arm();
        idle = true;
        onChange(true);
    };
    const wake = () => {
        if (idle) {
            idle = false;
            onChange(false);
        }
        arm();
    };
    const onOver = (event: Event) => {
        hovering = insideHold(event.target);
    };
    const onLeave = () => {
        hovering = false;
    };
    for (const type of ACTIVITY) root.addEventListener(type, wake, { passive: true });
    root.addEventListener('pointerover', onOver);
    root.addEventListener('pointerleave', onLeave);
    window.addEventListener('keydown', wake);
    arm();
    return () => {
        clearTimeout(timer);
        for (const type of ACTIVITY) root.removeEventListener(type, wake);
        root.removeEventListener('pointerover', onOver);
        root.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('keydown', wake);
    };
};
