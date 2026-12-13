import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';

type Props = Record<string, string>;

interface Plausible {
    (event: string, options?: { props?: Props }): void;
    q?: unknown[][];
    o?: object;
    init?: (options?: object) => void;
}

declare global {
    interface Window {
        plausible?: Plausible;
    }
}

const PLAUSIBLE_SCRIPT = 'https://plausible.canine.tools/js/pa-dCMvQpiD1-AJmi8o3xviO.js';

const enabled = () => getSetting(SETTINGS.analytics);

const trackEvent = (name: string, props: Props = {}) => {
    if (enabled()) window.plausible?.(name, { props });
};

const installPlausible = () => {
    const script = document.createElement('script');
    script.async = true;
    script.src = PLAUSIBLE_SCRIPT;
    document.head.append(script);
    const plausible: Plausible =
        window.plausible ??
        ((...args: unknown[]) => {
            (plausible.q ??= []).push(args);
        });
    plausible.init ??= (options) => {
        plausible.o = options ?? {};
    };
    window.plausible = plausible;
    plausible.init();
};

export const initAnalytics = (): void => {
    if (!enabled()) return;
    installPlausible();
    trackEvent('pageview', { path: window.location.pathname });
};
