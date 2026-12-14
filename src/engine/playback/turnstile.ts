import { TURNSTILE_SCRIPT_URL, type ChallengeSolver } from '@/engine/api/session';
import { i18n } from '@/i18n';
import styles from './turnstile.module.css';

interface TurnstileOptions {
    sitekey: string;
    appearance: 'interaction-only';
    'before-interactive-callback': () => void;
    'after-interactive-callback': () => void;
    callback: (token: string) => void;
    'error-callback': () => void;
    'timeout-callback': () => void;
}

interface TurnstileApi {
    render(container: HTMLElement, options: TurnstileOptions): string;
    reset(widgetId: string): void;
    remove(widgetId: string): void;
}

declare global {
    interface Window {
        turnstile?: TurnstileApi;
    }
}

const CHALLENGE_TIMEOUT_MS = 45_000;

let scriptPromise: Promise<TurnstileApi> | null = null;

const loadTurnstile = (): Promise<TurnstileApi> => {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = TURNSTILE_SCRIPT_URL;
        script.async = true;
        script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
        script.onerror = () => {
            scriptPromise = null;
            reject(new Error('turnstile failed to load'));
        };
        document.head.appendChild(script);
    });
    return scriptPromise;
};

const challengeBox = (): { box: HTMLDivElement; slot: HTMLDivElement } => {
    const box = document.createElement('div');
    box.className = styles.box ?? '';
    box.hidden = true;
    const label = document.createElement('div');
    label.className = styles.label ?? '';
    label.textContent = i18n.t('engine.playback.turnstile');
    const slot = document.createElement('div');
    box.append(label, slot);
    document.body.appendChild(box);
    return { box, slot };
};

const removeWidget = (turnstile: TurnstileApi, widgetId: string): void => {
    try {
        turnstile.remove(widgetId);
    } catch {
        return;
    }
};

export const solveTurnstile: ChallengeSolver = async (siteKey) => {
    const turnstile = await loadTurnstile();
    const { box, slot } = challengeBox();
    let widgetId: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await new Promise<string>((resolve, reject) => {
            timer = setTimeout(() => reject(new Error('challenge timed out')), CHALLENGE_TIMEOUT_MS);
            widgetId = turnstile.render(slot, {
                sitekey: siteKey,
                appearance: 'interaction-only',
                'before-interactive-callback': () => (box.hidden = false),
                'after-interactive-callback': () => (box.hidden = true),
                callback: resolve,
                'error-callback': () => reject(new Error('challenge error')),
                'timeout-callback': () => {
                    if (widgetId !== undefined) turnstile.reset(widgetId);
                },
            });
        });
    } finally {
        clearTimeout(timer);
        if (widgetId !== undefined) removeWidget(turnstile, widgetId);
        box.remove();
    }
};
