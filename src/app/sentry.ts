import * as Sentry from '@sentry/browser';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { IGNORE_ERRORS, isInjectionNoise } from './sentry-filters';

const SENTRY_DSN: string = import.meta.env.VITE_SENTRY_DSN ?? '';
const RELEASE = '5.0.7';

export const initSentry = () => {
    if (!SENTRY_DSN || !getSetting(SETTINGS.analytics)) return;
    Sentry.init({
        dsn: SENTRY_DSN,
        release: RELEASE,
        integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration()],
        ignoreErrors: IGNORE_ERRORS,
        beforeSend: (event) => (isInjectionNoise(event) ? null : event),
        tracesSampleRate: 1.0,
        tracePropagationTargets: ['localhost', /^https:\/\/.*\.edideaur\.works/],
        replaysSessionSampleRate: 0.1,
        replaysOnErrorSampleRate: 1.0,
    });
};
