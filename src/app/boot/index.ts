import { consumeOAuthRedirect } from '@/engine/accounts/auth';
import { installThirdPartyProxy } from '@/engine/api/thirdparty';
import { loadCustomCovers } from '@/engine/covers';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { initSentry } from '../sentry';
import { initAnalytics } from './analytics';
import { redirectLegacyHash } from './legacyHash';
import { watchMetadataSource } from './metadataSource';
import { startPrefetch } from './prefetch';
import { registerPwa } from './pwa';

export const boot = (): void => {
    redirectLegacyHash();
    // Neither analytics nor session replay should see the account callback URL.
    let allowTelemetry = true;
    try {
        consumeOAuthRedirect();
    } catch (error) {
        allowTelemetry = false;
        useAuth.setState({ error: errorMessage(error) });
    }
    installThirdPartyProxy();
    window.addEventListener('hashchange', redirectLegacyHash);
    watchMetadataSource();
    void loadCustomCovers();
    // The password form still needs its token from the URL.
    if (allowTelemetry && !/^\/reset-password\/?$/i.test(location.pathname)) {
        initSentry();
        initAnalytics();
    }
    registerPwa();
    startPrefetch();
};
