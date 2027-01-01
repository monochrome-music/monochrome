import { afterEach, describe, expect, test, vi } from 'vitest';
import { setSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { MUSIC_ROOT, catalogJson, withMetadataSource } from './http';

const requestedUrl = async (): Promise<string> => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await catalogJson('/tracks/1');
    return String(fetchMock.mock.calls[0]?.[0]);
};

describe('experimental metadata', () => {
    afterEach(() => localStorage.clear());

    test('marks requests only while it is on', () => {
        expect(withMetadataSource('/a')).toBe('/a');
        setSetting(SETTINGS.mdbMetadata, true);
        expect(withMetadataSource('/a')).toBe('/a?meta=mdb');
        expect(withMetadataSource('/a?q=1')).toBe('/a?q=1&meta=mdb');
    });

    test('reaches the catalogue', async () => {
        setSetting(SETTINGS.mdbMetadata, true);
        expect(await requestedUrl()).toBe(`${MUSIC_ROOT}/catalog/tracks/1?meta=mdb`);
        vi.unstubAllGlobals();
    });
});

describe('catalogJson dev mode', () => {
    afterEach(() => {
        localStorage.clear();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    test('uses the catalog API by default', async () => {
        expect(await requestedUrl()).toBe(`${MUSIC_ROOT}/catalog/tracks/1`);
    });

    test('routes through the dev server when enabled', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        setSetting(SETTINGS.devMode, true);
        setSetting(SETTINGS.devModeUrl, ' http://localhost:9000// ');
        expect(await requestedUrl()).toBe('http://localhost:9000/tracks/1');
    });

    test('falls back to the default dev url when empty', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        setSetting(SETTINGS.devMode, true);
        expect(await requestedUrl()).toBe('http://127.0.0.1:8000/tracks/1');
    });
});
