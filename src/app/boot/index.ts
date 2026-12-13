import { initAnalytics } from './analytics';
import { redirectLegacyHash } from './legacyHash';
import { registerPwa } from './pwa';

export const boot = (): void => {
    redirectLegacyHash();
    window.addEventListener('hashchange', redirectLegacyHash);
    initAnalytics();
    registerPwa();
};
