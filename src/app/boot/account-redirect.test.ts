import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuthToken } from '@/engine/accounts/config';
import { useAuth } from '@/stores/auth';
import { initSentry } from '../sentry';
import { initAnalytics } from './analytics';
import { boot } from './index';
import { redirectLegacyHash } from './legacyHash';

vi.mock('@/engine/api/thirdparty', () => ({ installThirdPartyProxy: vi.fn() }));
vi.mock('@/engine/covers', () => ({ loadCustomCovers: vi.fn() }));
vi.mock('./prefetch', () => ({ startPrefetch: vi.fn() }));
vi.mock('./pwa', () => ({ registerPwa: vi.fn() }));
vi.mock('../sentry', () => ({ initSentry: vi.fn(() => location.href) }));
vi.mock('./analytics', () => ({ initAnalytics: vi.fn(() => location.href) }));

afterEach(() => {
    window.removeEventListener('hashchange', redirectLegacyHash);
    history.replaceState(null, '', '/');
    localStorage.clear();
    useAuth.setState({ error: null });
    vi.clearAllMocks();
});

describe('account redirects at boot', () => {
    it.each(['/?oauth=ok&secret=test', '/#secret=test', '/?lang=en#secret=test', '/#/?secret=test'])(
        'cleans %s before telemetry starts',
        (path) => {
            history.replaceState(null, '', path);
            boot();
            expect(getAuthToken()).toBe('test');
            expect(initSentry).toHaveReturnedWith(`${location.origin}/`);
            expect(initAnalytics).toHaveReturnedWith(`${location.origin}/`);
        }
    );

    it('keeps a slash in an OAuth fragment out of the page path', () => {
        history.replaceState(null, '', '/#secret=one/two');
        boot();
        expect(getAuthToken()).toBe('one/two');
        expect(initAnalytics).toHaveReturnedWith(`${location.origin}/`);
    });

    it('preserves password reset links without starting telemetry', () => {
        history.replaceState(null, '', '/reset-password?token=test');
        boot();
        expect(location.search).toBe('?token=test');
        expect(initSentry).not.toHaveBeenCalled();
        expect(initAnalytics).not.toHaveBeenCalled();
    });

    it('keeps sign-in errors available to the UI', () => {
        history.replaceState(null, '', '/?error=denied&error_description=cancelled');
        boot();
        expect(location.search).toBe('');
        expect(useAuth.getState().error).toBe('denied: cancelled');
        expect(initSentry).not.toHaveBeenCalled();
        expect(initAnalytics).not.toHaveBeenCalled();
    });
});
