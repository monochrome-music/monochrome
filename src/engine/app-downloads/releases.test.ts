import { describe, expect, it, vi } from 'vitest';
import {
    PLATFORMS,
    detectPlatform,
    fetchAllReleases,
    fetchRelease,
    formatSize,
    orderPlatforms,
    pickFiles,
    sideloadLinks,
    versionOf,
    type PlatformId,
} from './releases';

const asset = (name: string, size = 1048576) => ({ name, size, browser_download_url: `https://dl/${name}` });

const desktop = {
    tag_name: 'v2.0.33',
    assets: [
        asset('latest.json'),
        asset('Monochrome.Desktop-2.0.33-1.x86_64.rpm'),
        asset('Monochrome.Desktop-2.0.33-1.x86_64.rpm.sig'),
        asset('Monochrome.Desktop_2.0.33_aarch64.app.tar.gz'),
        asset('Monochrome.Desktop_2.0.33_aarch64.dmg'),
        asset('Monochrome.Desktop_2.0.33_amd64.AppImage'),
        asset('Monochrome.Desktop_2.0.33_amd64.deb'),
        asset('Monochrome.Desktop_2.0.33_x64-setup.exe'),
        asset('Monochrome.Desktop_2.0.33_x64_en-US.msi'),
        asset('Monochrome.Desktop_2.0.33_x64_en-US.msi.sig'),
    ],
};

const mobile = {
    tag_name: 'v0.2.8',
    assets: [asset('Monochrome-0.2.8-unsigned.ipa'), asset('Monochrome-0.2.8.apk'), asset('source.json')],
};

const byId = (id: PlatformId) => {
    const platform = PLATFORMS.find((p) => p.id === id);
    if (!platform) throw new Error(id);
    return platform;
};

describe('app downloads', () => {
    it('picks desktop installers and skips signatures', () => {
        const names = (id: PlatformId) => pickFiles(byId(id), desktop).files.map((f) => f.url.split('/').pop());
        expect(names('windows')).toEqual([
            'Monochrome.Desktop_2.0.33_x64-setup.exe',
            'Monochrome.Desktop_2.0.33_x64_en-US.msi',
        ]);
        expect(names('macos')).toEqual(['Monochrome.Desktop_2.0.33_aarch64.dmg']);
        expect(names('linux')).toEqual([
            'Monochrome.Desktop_2.0.33_amd64.AppImage',
            'Monochrome.Desktop_2.0.33_amd64.deb',
            'Monochrome.Desktop-2.0.33-1.x86_64.rpm',
        ]);
    });

    it('picks mobile builds and the sideload source', () => {
        expect(pickFiles(byId('android'), mobile).files[0]?.url).toBe('https://dl/Monochrome-0.2.8.apk');
        const ios = pickFiles(byId('ios'), mobile);
        expect(ios.files[0]?.url).toBe('https://dl/Monochrome-0.2.8-unsigned.ipa');
        expect(ios.sourceUrl).toBe('https://dl/source.json');
        expect(sideloadLinks('https://dl/source.json')).toEqual({
            altstore: 'altstore://source?url=https%3A%2F%2Fdl%2Fsource.json',
            sidestore: 'sidestore://source?url=https%3A%2F%2Fdl%2Fsource.json',
            flarestore: 'flarestore://addRepo=https://dl/source.json',
        });
    });

    it('handles a missing release', () => {
        expect(pickFiles(byId('android'), null)).toEqual({ files: [], sourceUrl: null });
    });

    it('formats versions and sizes', () => {
        expect(versionOf(mobile)).toBe('0.2.8');
        expect(formatSize(16402709)).toBe('16 MB');
        expect(formatSize(5 * 1048576)).toBe('5.0 MB');
        expect(formatSize(0)).toBe('');
    });

    it('detects platforms', () => {
        expect(detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5)).toBe('android');
        expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe('ios');
        expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios');
        expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('macos');
        expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0)).toBe('windows');
        expect(detectPlatform('Mozilla/5.0 (X11; Linux x86_64)', 0)).toBe('linux');
    });

    it('moves the detected platform first', () => {
        expect(orderPlatforms('linux').map((p) => p.id)).toEqual(['linux', 'android', 'ios', 'windows', 'macos']);
        expect(orderPlatforms(null).map((p) => p.id)).toEqual(['android', 'ios', 'windows', 'macos', 'linux']);
    });

    it('caches successful lookups and retries failures', async () => {
        const fail = vi.fn().mockResolvedValue({ ok: false, status: 403 });
        await expect(fetchRelease('desktop', fail)).rejects.toThrow('GitHub 403');
        const ok = vi.fn().mockResolvedValue({ ok: true, json: async () => desktop });
        expect(await fetchRelease('desktop', ok)).toBe(desktop);
        expect(await fetchRelease('desktop', ok)).toBe(desktop);
        expect(ok).toHaveBeenCalledTimes(1);
    });

    it('loads both repos and nulls out failures', async () => {
        const impl = vi.fn().mockResolvedValue({ ok: false, status: 500 });
        expect(await fetchAllReleases(impl)).toEqual({ mobile: null, desktop: desktop });
    });
});
