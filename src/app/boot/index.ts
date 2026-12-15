import { installThirdPartyProxy } from '@/engine/api/thirdparty';
import { initAnalytics } from './analytics';
import { redirectLegacyHash } from './legacyHash';
import { registerPwa } from './pwa';

export const boot = (): void => {
    installThirdPartyProxy();
    redirectLegacyHash();
    window.addEventListener('hashchange', redirectLegacyHash);
    initAnalytics();
    registerPwa();
};
