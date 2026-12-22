import { installThirdPartyProxy } from '@/engine/api/thirdparty';
import { loadCustomCovers } from '@/engine/covers';
import { initAnalytics } from './analytics';
import { redirectLegacyHash } from './legacyHash';
import { startPrefetch } from './prefetch';
import { registerPwa } from './pwa';

export const boot = (): void => {
    installThirdPartyProxy();
    redirectLegacyHash();
    window.addEventListener('hashchange', redirectLegacyHash);
    void loadCustomCovers();
    initAnalytics();
    registerPwa();
    startPrefetch();
};
