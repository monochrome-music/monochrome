import { afterEach, describe, expect, it } from 'vitest';
import { resetSetting, setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { initAnalytics } from './analytics';
import { legacyHashPath } from './legacyHash';

describe('legacyHashPath', () => {
    it('maps hash routes to paths', () => {
        expect(legacyHashPath('#/album/123')).toBe('/album/123');
        expect(legacyHashPath('#album/123')).toBe('/album/123');
    });

    it('ignores plain anchors', () => {
        expect(legacyHashPath('')).toBeNull();
        expect(legacyHashPath('#top')).toBeNull();
    });
});

describe('initAnalytics', () => {
    const scripts = () => document.head.querySelectorAll('script[src*="plausible"]');

    afterEach(() => {
        scripts().forEach((script) => script.remove());
        delete window.plausible;
        resetSetting(SETTINGS.analytics);
    });

    it('does nothing when analytics is disabled', () => {
        setSetting(SETTINGS.analytics, false);
        initAnalytics();
        expect(scripts()).toHaveLength(0);
        expect(window.plausible).toBeUndefined();
    });

    it('loads plausible and queues a pageview when enabled', () => {
        initAnalytics();
        expect(scripts()).toHaveLength(1);
        expect(window.plausible?.q).toEqual([['pageview', { props: { path: window.location.pathname } }]]);
    });
});
